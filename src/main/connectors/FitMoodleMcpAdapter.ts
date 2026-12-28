import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Client } from '@modelcontextprotocol/sdk/client/index.js';
import type { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { RawAcademicItem } from '../../shared/types';
import type { IngestionPipeline } from '../pipeline/IngestionPipeline';
import type { SecureCredentialStore } from '../storage/SecureCredentialStore';
import { HcmusMoodleAdapter } from './HcmusMoodleAdapter';
import type { ConnectorSyncOutput, ISourceConnector } from './ISourceConnector';
import {
  buildCanonicalMoodleExternalId,
  cleanMoodleTitle,
  decodeHtmlEntities,
  dedupMoodleRawItems,
  isNonDeadlineMoodleEvent,
  resolveMoodleDeadlineEpochSec,
  stripHtmlAndDecode,
} from './moodleEventUtils';

export interface FitMoodleAuthConfig {
  token?: string;
  cookie?: string;
  username?: string;
  password?: string;
  icsUrl?: string;
  sessionConnected?: boolean;
  baseUrl?: string;
}

function resolveDefaultMcpEntry(): string {
  const packagedEntry = process.resourcesPath
    ? resolve(process.resourcesPath, 'vendor', 'fit-hcmus-mcp', 'dist', 'index.js')
    : '';
  const moduleDir = typeof __dirname === 'string' ? __dirname : dirname(fileURLToPath(import.meta.url));
  const candidates = [
    ...(packagedEntry ? [packagedEntry] : []),
    resolve(process.cwd(), 'vendor', 'fit-hcmus-mcp', 'dist', 'index.js'),
    resolve(moduleDir, '..', '..', '..', 'vendor', 'fit-hcmus-mcp', 'dist', 'index.js'),
    resolve(moduleDir, '..', '..', 'vendor', 'fit-hcmus-mcp', 'dist', 'index.js'),
  ];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return candidates[0];
}

interface McpTextContent {
  type: string;
  text?: string;
}

function extractMcpText(result: unknown): string {
  if (!result || typeof result !== 'object' || !('content' in result)) return '';
  const content = (result as { content?: unknown }).content;
  if (!Array.isArray(content)) return '';
  return (content as McpTextContent[])
    .filter((c) => c.type === 'text' && typeof c.text === 'string')
    .map((c) => c.text!)
    .join('\n');
}

/**
 * Adapter around pnthuc/fit-hcmus-mcp + companion browser/iCal delegate
 * ('persist:hcmus-moodle-fit') so FIT students never get blocked by
 * `core_webservice_get_site_info` `accessexception` restrictions.
 */
export class FitMoodleMcpAdapter implements ISourceConnector {
  readonly source = 'FIT_MOODLE' as const;
  readonly label = 'Moodle Khoa CNTT (tùy chọn)';
  private readonly serverEntryPath: string;
  private readonly webDelegate: HcmusMoodleAdapter;

  constructor(
    private readonly getAuthConfig: () => FitMoodleAuthConfig,
    serverEntryPath?: string,
    private readonly isEnabled: () => boolean = () => true,
  ) {
    this.serverEntryPath = serverEntryPath ?? resolveDefaultMcpEntry();
    this.webDelegate = new HcmusMoodleAdapter(
      () => {
        const a = this.getAuthConfig();
        return {
          baseUrl: a.baseUrl ?? 'https://courses.fit.hcmus.edu.vn',
          icsUrl: a.icsUrl,
          sessionConnected: a.sessionConnected,
        };
      },
      fetch,
      {
        source: 'FIT_MOODLE',
        label: this.label,
        partition: 'persist:hcmus-moodle-fit',
      },
    );
  }

  static fromCredentialStore(
    store: SecureCredentialStore,
    getUsername: () => string | undefined,
    serverEntryPath?: string,
    isEnabled: () => boolean = () => true,
    getExtras: () => { baseUrl?: string; icsUrl?: string; sessionConnected?: boolean } = () => ({}),
  ): FitMoodleMcpAdapter {
    return new FitMoodleMcpAdapter(
      () => {
        const extras = getExtras();
        return {
          token: store.getSecret('moodleToken'),
          cookie: store.getSecret('moodleCookie'),
          username: getUsername(),
          password: store.getSecret('moodlePassword'),
          icsUrl: extras.icsUrl,
          sessionConnected: extras.sessionConnected,
          baseUrl: extras.baseUrl ?? 'https://courses.fit.hcmus.edu.vn',
        };
      },
      serverEntryPath,
      isEnabled,
    );
  }

  isConfigured(): boolean {
    if (!this.isEnabled()) return false;
    const auth = this.getAuthConfig();
    return Boolean(
      auth.sessionConnected ||
        auth.icsUrl?.trim() ||
        auth.token?.trim() ||
        auth.cookie?.trim() ||
        (auth.username && auth.password),
    );
  }

  private hasMcpCredentials(auth: FitMoodleAuthConfig): boolean {
    return Boolean(
      auth.token?.trim() || auth.cookie?.trim() || (auth.username && auth.password),
    );
  }

  private async createTransport(auth: FitMoodleAuthConfig): Promise<StdioClientTransport> {
    const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js');
    const env: Record<string, string> = {};
    for (const [k, v] of Object.entries(process.env)) {
      if (v !== undefined) env[k] = v;
    }
    env.FIT_MOODLE_URL = auth.baseUrl ?? 'https://courses.fit.hcmus.edu.vn';
    if (auth.token) env.FIT_MOODLE_TOKEN = auth.token;
    if (auth.cookie) env.FIT_MOODLE_COOKIE = auth.cookie;
    if (auth.username) env.FIT_MOODLE_USERNAME = auth.username;
    if (auth.password) env.FIT_MOODLE_PASSWORD = auth.password;

    const isElectronRuntime = Boolean(process.versions.electron);
    if (isElectronRuntime) {
      env.ELECTRON_RUN_AS_NODE = '1';
    }

    return new StdioClientTransport({
      command: isElectronRuntime ? process.execPath : 'node',
      args: [this.serverEntryPath],
      env,
      stderr: 'pipe',
    });
  }

  /**
   * Connects to vendor/fit-hcmus-mcp and discovers its 21 MCP tools.
   * Useful for health-checks and integration verification without Moodle credentials.
   */
  async listAvailableTools(): Promise<string[]> {
    const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
    const transport = await this.createTransport({});
    const client = new Client(
      { name: 'ustodate-mcp-client', version: '1.0.0' },
      { capabilities: {} },
    );
    try {
      await client.connect(transport);
      const res = await client.listTools();
      return res.tools.map((t) => t.name);
    } finally {
      await client.close().catch(() => {});
    }
  }

  async openInteractiveFitMoodleWindow(
    pipeline: IngestionPipeline,
    onSessionSaved?: (connected: boolean, discoveredIcsUrl?: string) => void,
    onReconcileIds?: (activeExternalIds: string[]) => void,
  ): Promise<{ ok: boolean; message: string; discoveredIcsUrl?: string }> {
    return this.webDelegate.openInteractiveMoodleWindow(
      pipeline,
      onSessionSaved,
      onReconcileIds,
    );
  }

  async testConnection(): Promise<{ ok: boolean; message: string }> {
    const auth = this.getAuthConfig();

    if (auth.icsUrl?.trim()) {
      return this.webDelegate.testConnection();
    }

    if (!this.hasMcpCredentials(auth)) {
      if (auth.sessionConnected) {
        return {
          ok: true,
          message: 'Phiên đăng nhập trình duyệt FIT Moodle đang hoạt động.',
        };
      }
      return {
        ok: false,
        message: 'Hãy bấm Đăng nhập FIT Moodle hoặc dán link lịch .ics.',
      };
    }

    const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
    const transport = await this.createTransport(auth);
    const client = new Client(
      { name: 'ustodate-mcp-test', version: '1.0.0' },
      { capabilities: {} },
    );
    try {
      await client.connect(transport);
      const res = await client.callTool({ name: 'fit_auth_status', arguments: {} });
      const text = extractMcpText(res);
      if (!res.isError) {
        const firstLine =
          text.split('\n').find((l) => l.trim().length > 0) ??
          'Đã kết nối FIT@HCMUS Moodle.';
        return { ok: true, message: firstLine.replace(/^#+\s*/, '') };
      }

      // If core_webservice_get_site_info returns accessexception, test course/calendar calls directly
      if (/accessexception/i.test(text)) {
        const [assignProbe, calProbe] = await Promise.all([
          this.callWsJson<{ courses?: unknown[] }>(
            client,
            'mod_assign_get_assignments',
            {},
          ),
          this.callWsJson<{ events?: unknown[] }>(
            client,
            'core_calendar_get_action_events_by_timesort',
            { limitnum: 5 },
          ),
        ]);
        if (assignProbe?.courses || calProbe?.events) {
          return {
            ok: true,
            message: 'Đã kết nối FIT Moodle (chế độ đọc bài tập & lịch).',
          };
        }

        if (auth.sessionConnected) {
          return {
            ok: true,
            message: 'Đang dùng phiên đăng nhập trình duyệt FIT Moodle.',
          };
        }

        return {
          ok: false,
          message:
            'Mã Token bị Moodle FIT chặn quyền (accessexception — thường do copy nhầm mã RSS hoặc server khóa token). Hãy bấm "Đăng nhập FIT Moodle" ngay bên trên để kết nối trực tiếp không cần mã!',
        };
      }

      return { ok: false, message: text || 'Token hoặc mật khẩu không hợp lệ.' };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Không kết nối được FIT Moodle.',
      };
    } finally {
      await client.close().catch(() => {});
    }
  }

  private async callWsJson<T>(
    client: Client,
    wsfunction: string,
    params: Record<string, unknown> = {},
  ): Promise<T | null> {
    try {
      const res = await client.callTool({
        name: 'fit_call_moodle_ws',
        arguments: { wsfunction, params },
      }, undefined, { timeout: 15000 });
      if (res.isError) return null;
      const text = extractMcpText(res);
      return JSON.parse(text) as T;
    } catch {
      return null;
    }
  }

  async sync(): Promise<ConnectorSyncOutput> {
    if (!this.isConfigured()) {
      return { items: [], notes: 'Chưa cấu hình kết nối FIT Moodle' };
    }

    const auth = this.getAuthConfig();
    const items: RawAcademicItem[] = [];
    const seenIds = new Set<string>();
    const baseUrl = auth.baseUrl ?? 'https://courses.fit.hcmus.edu.vn';
    let mcpSucceeded = false;

    if (this.hasMcpCredentials(auth) && existsSync(this.serverEntryPath)) {
      const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
      const transport = await this.createTransport(auth);
      const client = new Client(
        { name: 'ustodate-mcp-client', version: '1.0.0' },
        { capabilities: {} },
      );

      try {
        await client.connect(transport);

        const assignRes = await this.callWsJson<{
          courses?: Array<{
            id: number;
            fullname: string;
            shortname: string;
            assignments?: Array<{
              id: number;
              cmid: number;
              name: string;
              intro?: string;
              duedate?: number;
              timemodified?: number;
            }>;
          }>;
        }>(client, 'mod_assign_get_assignments', {});

        if (assignRes?.courses) {
          mcpSucceeded = true;
        }
        for (const course of assignRes?.courses ?? []) {
          const shortname = decodeHtmlEntities(course.shortname).trim();
          const fullname = decodeHtmlEntities(course.fullname).trim();
          for (const a of course.assignments ?? []) {
            const cleanTitle = cleanMoodleTitle(a.name);
            const sourceUrl = `${baseUrl}/mod/assign/view.php?id=${a.cmid}`;
            const extId = buildCanonicalMoodleExternalId({
              source: 'FIT_MOODLE',
              url: sourceUrl,
              courseCode: shortname,
              cleanTitle,
              fallbackId: a.id,
            });
            if (seenIds.has(extId)) continue;
            seenIds.add(extId);

            const deadlineIso =
              a.duedate && a.duedate > 0
                ? new Date(a.duedate * 1000).toISOString()
                : undefined;
            const publishedIso = a.timemodified
              ? new Date(a.timemodified * 1000).toISOString()
              : new Date().toISOString();

            items.push({
              externalId: extId,
              source: 'FIT_MOODLE',
              title:
                shortname && !cleanTitle.toUpperCase().includes(shortname.toUpperCase())
                  ? `[${shortname}] ${cleanTitle}`
                  : cleanTitle,
              rawContent:
                stripHtmlAndDecode(a.intro ?? '') || `Bài tập môn ${fullname}`,
              courseCode: shortname,
              publishedAt: publishedIso,
              deadlineAt: deadlineIso,
              sourceUrl,
              preDetectedCategory: 'DEADLINE',
              tags: ['Moodle Khoa CNTT', shortname].filter(Boolean),
            });
          }
        }

        const nowSec = Math.floor(Date.now() / 1000);
        const eventsRes = await this.callWsJson<{
          events?: Array<{
            id: number;
            name: string;
            description?: string;
            timesort?: number;
            timestart?: number;
            timeduration?: number;
            eventtype?: string;
            url?: string;
            course?: { fullname?: string; shortname?: string };
          }>;
        }>(client, 'core_calendar_get_action_events_by_timesort', {
          timesortfrom: nowSec - 86400,
          timesortto: nowSec + 45 * 86400,
          limitnum: 100,
        });

        if (eventsRes?.events) {
          mcpSucceeded = true;
        }
        for (const ev of eventsRes?.events ?? []) {
          if (isNonDeadlineMoodleEvent(ev.eventtype, ev.name)) continue;
          const ts = resolveMoodleDeadlineEpochSec(ev);
          if (!ts) continue;
          const cleanTitle = cleanMoodleTitle(ev.name);
          const shortname = ev.course?.shortname
            ? decodeHtmlEntities(ev.course.shortname).trim()
            : undefined;
          const extId = buildCanonicalMoodleExternalId({
            source: 'FIT_MOODLE',
            url: ev.url,
            courseCode: shortname,
            cleanTitle,
            fallbackId: ev.id,
          });
          if (seenIds.has(extId)) continue;
          seenIds.add(extId);

          const deadlineIso = new Date(ts * 1000).toISOString();
          items.push({
            externalId: extId,
            source: 'FIT_MOODLE',
            title:
              shortname && !cleanTitle.toUpperCase().includes(shortname.toUpperCase())
                ? `[${shortname}] ${cleanTitle}`
                : cleanTitle,
            rawContent: stripHtmlAndDecode(ev.description ?? '') || cleanTitle,
            courseCode: shortname,
            publishedAt: new Date().toISOString(),
            deadlineAt: deadlineIso,
            sourceUrl: ev.url ?? baseUrl,
            preDetectedCategory: 'DEADLINE',
            tags: ['Moodle Khoa CNTT', ...(shortname ? [shortname] : [])],
          });
        }

        const siteInfo = await this.callWsJson<{ userid?: number }>(
          client,
          'core_webservice_get_site_info',
          {},
        );
        if (siteInfo?.userid) {
          const notifRes = await this.callWsJson<{
            notifications?: Array<{
              id: number;
              subject?: string;
              smallmessage?: string;
              fullmessagehtml?: string;
              timecreated: number;
              contexturl?: string;
            }>;
          }>(client, 'message_popup_get_popup_notifications', {
            useridto: siteInfo.userid,
            limit: 50,
            offset: 0,
          });

          for (const n of notifRes?.notifications ?? []) {
            const extId = `fit-notif-${n.id}`;
            if (seenIds.has(extId)) continue;
            seenIds.add(extId);
            const cleanSubject = n.subject ? decodeHtmlEntities(n.subject) : '';
            const cleanBody = stripHtmlAndDecode(
              n.fullmessagehtml ?? n.smallmessage ?? '',
            );
            items.push({
              externalId: extId,
              source: 'FIT_MOODLE',
              title: cleanSubject || `Thông báo FIT Moodle #${n.id}`,
              rawContent: cleanBody || cleanSubject || '',
              publishedAt: new Date(n.timecreated * 1000).toISOString(),
              sourceUrl: n.contexturl ?? baseUrl,
              tags: ['Moodle Khoa CNTT', 'Thông báo'],
            });
          }
        }
      } catch {
        // Fallback smoothly to web/iCal delegate below if MCP fails
      } finally {
        await client.close().catch(() => {});
      }
    }

    // Merge / fall back to .ics + browser session ('persist:hcmus-moodle-fit')
    let delegateOut: ConnectorSyncOutput | undefined;
    if (auth.icsUrl?.trim() || (!mcpSucceeded && auth.sessionConnected)) {
      delegateOut = await this.webDelegate.sync();
      for (const it of delegateOut.items) {
        if (!seenIds.has(it.externalId)) {
          seenIds.add(it.externalId);
          items.push(it);
        }
      }
    }

    if (!mcpSucceeded && (!delegateOut || delegateOut.skipReconcile)) {
      return {
        items: dedupMoodleRawItems(items),
        skipReconcile: true,
        notes: delegateOut?.notes ?? 'Không tải được Moodle Khoa. Kiểm tra mã hoặc đăng nhập lại.',
      };
    }

    return {
      items: dedupMoodleRawItems(items),
      ...(delegateOut?.notes ? { notes: delegateOut.notes, skipReconcile: true } : {}),
    };
  }
}
