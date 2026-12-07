import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { z } from 'zod';
import {
  EXTENSION_BRIDGE_HOST,
  EXTENSION_BRIDGE_PORT,
} from '../../shared/hcmus-constants';
import type { IngestionPipeline } from '../pipeline/IngestionPipeline';
import type { AcademicRepository } from '../storage/AcademicRepository';
import {
  parsePortalExamsHtml,
  parsePortalGradesHtml,
  parsePortalTimetableHtml,
} from './HcmusPortalAdapter';

const FbPostPayloadSchema = z.object({
  externalId: z.string().min(1),
  groupName: z.string().min(1),
  author: z.string().optional(),
  authorRole: z.enum(['ADMIN', 'MODERATOR', 'MEMBER', 'ANONYMOUS']).optional(),
  isPinnedOrFeatured: z.boolean().optional(),
  isManualPin: z.boolean().optional(),
  title: z.string().optional(),
  content: z.string().min(1),
  postUrl: z.string().optional(),
  publishedAt: z.string().optional(),
});

const PortalSnapshotSchema = z.object({
  kind: z.enum(['TIMETABLE', 'EXAMS', 'GRADES', 'AUTO']),
  html: z.string().min(10),
  semester: z.string().optional(),
});

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-USTODATE-Token',
  });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 2 * 1024 * 1024) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return JSON.parse(text);
}

/**
 * Localhost HTTP Bridge (127.0.0.1:47821) for the Companion Chrome/Edge Extension.
 * Receives pinned HCMUS Facebook Group/Page posts and Portal snapshots securely.
 */
export class FbExtensionBridgeAdapter {
  private server: Server | null = null;
  private actualPort = EXTENSION_BRIDGE_PORT;
  private lastPingAt: number | null = null;
  private ingestedCount = 0;

  constructor(
    private readonly pipeline: IngestionPipeline,
    private readonly repo: AcademicRepository,
    private readonly getToken: () => string,
    private readonly onPortalDataUpdated?: () => void,
  ) {}

  getPort(): number {
    return this.actualPort;
  }

  wasConnectedRecently(): boolean {
    return this.lastPingAt !== null && Date.now() - this.lastPingAt < 30 * 60_000;
  }

  getIngestedCount(): number {
    return this.ingestedCount;
  }

  async start(port = EXTENSION_BRIDGE_PORT): Promise<number> {
    if (this.server) return this.actualPort;

    this.server = createServer(async (req, res) => {
      try {
        if (req.method === 'OPTIONS') {
          sendJson(res, 204, {});
          return;
        }

        const url = new URL(
          req.url ?? '/',
          `http://${EXTENSION_BRIDGE_HOST}:${this.actualPort}`,
        );

        if (req.method === 'GET' && url.pathname === '/api/health') {
          this.lastPingAt = Date.now();
          const settings = this.repo.getSettings();
          sendJson(res, 200, {
            ok: true,
            app: 'USTODATE',
            pinnedFbGroups: settings.pinnedFbGroups,
            ingestedCount: this.ingestedCount,
          });
          return;
        }

        // Token check for mutating endpoints
        const token = req.headers['x-ustodate-token'];
        if (typeof token !== 'string' || token !== this.getToken()) {
          sendJson(res, 401, { ok: false, error: 'INVALID_PAIR_TOKEN' });
          return;
        }

        this.lastPingAt = Date.now();

        if (req.method === 'POST' && url.pathname === '/api/ingest/fb-post') {
          const rawBody = await readJsonBody(req);
          const payload = FbPostPayloadSchema.parse(rawBody);

          const title =
            payload.title?.trim() ||
            `[${payload.groupName}] ${payload.content.slice(0, 72).replace(/\s+/g, ' ')}`;

          const ctx = await this.pipeline.ingest({
            externalId: `fb-${payload.externalId}`,
            source: 'FB_GROUP',
            title,
            rawContent: payload.content,
            lecturerName: payload.author,
            publishedAt: payload.publishedAt ?? new Date().toISOString(),
            sourceUrl: payload.postUrl,
            tags: ['Group FB', payload.groupName],
            fbMeta: {
              authorRole: payload.authorRole,
              isPinnedOrFeatured: payload.isPinnedOrFeatured,
              isManualPin: payload.isManualPin,
            },
          });

          if (!ctx.shouldStop) {
            this.ingestedCount++;
          }

          sendJson(res, 200, {
            ok: true,
            duplicate: ctx.stopReason === 'DUPLICATE',
            filteredOut: ctx.stopReason === 'FILTERED_OUT',
            itemId: ctx.persistedItem?.id,
          });
          return;
        }

        if (req.method === 'POST' && url.pathname === '/api/ingest/portal-snapshot') {
          const rawBody = await readJsonBody(req);
          const payload = PortalSnapshotSchema.parse(rawBody);
          let imported = 0;

          if (payload.kind === 'TIMETABLE' || payload.kind === 'AUTO') {
            const classes = parsePortalTimetableHtml(
              payload.html,
              payload.semester,
            );
            if (classes.length > 0) {
              this.repo.replaceWeeklyClasses(classes, false);
              imported += classes.length;
            }
          }
          if (payload.kind === 'EXAMS' || payload.kind === 'AUTO') {
            const exams = parsePortalExamsHtml(payload.html);
            if (exams.length > 0) {
              this.repo.replaceExamSchedules(exams, false);
              imported += exams.length;
            }
          }
          if (payload.kind === 'GRADES' || payload.kind === 'AUTO') {
            const grades = parsePortalGradesHtml(payload.html, payload.semester);
            if (grades.length > 0) {
              this.repo.replaceCourseGrades(grades, false);
              imported += grades.length;
            }
          }

          if (imported > 0) {
            this.onPortalDataUpdated?.();
          }

          sendJson(res, 200, { ok: true, imported });
          return;
        }

        sendJson(res, 404, { ok: false, error: 'NOT_FOUND' });
      } catch (err) {
        sendJson(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : 'BAD_REQUEST',
        });
      }
    });

    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject);
      this.server!.listen(port, EXTENSION_BRIDGE_HOST, () => {
        const addr = this.server!.address();
        if (addr && typeof addr === 'object') {
          this.actualPort = addr.port;
        }
        resolve();
      });
    });

    return this.actualPort;
  }

  async stop(): Promise<void> {
    if (!this.server) return;
    await new Promise<void>((resolve) => {
      this.server!.close(() => resolve());
    });
    this.server = null;
  }
}
