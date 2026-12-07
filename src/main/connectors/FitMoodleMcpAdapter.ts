import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { RawAcademicItem } from '../../shared/types';
import type { SecureCredentialStore } from '../storage/SecureCredentialStore';
import type { ConnectorSyncOutput, ISourceConnector } from './ISourceConnector';

export interface FitMoodleAuthConfig {
  token?: string;
  cookie?: string;
  username?: string;
  password?: string;
  baseUrl?: string;
}

function resolveDefaultMcpEntry(): string {
  const candidates = [
    resolve(process.cwd(), 'vendor', 'fit-hcmus-mcp', 'dist', 'index.js'),
    resolve(__dirname, '..', '..', '..', 'vendor', 'fit-hcmus-mcp', 'dist', 'index.js'),
    resolve(__dirname, '..', '..', 'vendor', 'fit-hcmus-mcp', 'dist', 'index.js'),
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
 * Adapter around pnthuc/fit-hcmus-mcp using @modelcontextprotocol/sdk stdio transport.
 * Spawns the MCP server only for the duration of a sync tick and closes it in `finally`
 * so idle memory stays near 0 MB.
 */
export class FitMoodleMcpAdapter implements ISourceConnector {
  readonly source = 'FIT_MOODLE' as const;
  readonly label = 'Moodle Khoa CNTT (tùy chọn)';
  private readonly serverEntryPath: string;

  constructor(
    private readonly getAuthConfig: () => FitMoodleAuthConfig,
    serverEntryPath?: string,
    private readonly isEnabled: () => boolean = () => true,
  ) {
    this.serverEntryPath = serverEntryPath ?? resolveDefaultMcpEntry();
  }

  static fromCredentialStore(
    store: SecureCredentialStore,
    getUsername: () => string | undefined,
    serverEntryPath?: string,
    isEnabled: () => boolean = () => true,
  ): FitMoodleMcpAdapter {
    return new FitMoodleMcpAdapter(
      () => ({
        token: store.getSecret('moodleToken'),
        cookie: store.getSecret('moodleCookie'),
        username: getUsername(),
        password: store.getSecret('moodlePassword'),
        baseUrl: 'https://courses.fit.hcmus.edu.vn',
      }),
      serverEntryPath,
      isEnabled,
    );
  }

  isConfigured(): boolean {
    if (!this.isEnabled()) return false;
    const auth = this.getAuthConfig();
    return Boolean(
      auth.token || auth.cookie || (auth.username && auth.password),
    );
  }

  private createTransport(auth: FitMoodleAuthConfig): StdioClientTransport {
    const env: Record<string, string> = {};
    for (const [k, v] of Object.entries(process.env)) {
      if (v !== undefined) env[k] = v;
    }
    env.FIT_MOODLE_URL = auth.baseUrl ?? 'https://courses.fit.hcmus.edu.vn';
    if (auth.token) env.FIT_MOODLE_TOKEN = auth.token;
    if (auth.cookie) env.FIT_MOODLE_COOKIE = auth.cookie;
    if (auth.username) env.FIT_MOODLE_USERNAME = auth.username;
    if (auth.password) env.FIT_MOODLE_PASSWORD = auth.password;

    // If running inside Electron, ELECTRON_RUN_AS_NODE lets Electron binary act as Node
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
    const transport = this.createTransport({});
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

  async testConnection(): Promise<{ ok: boolean; message: string }> {
    if (!this.isConfigured()) {
      return {
        ok: false,
        message: 'Chưa có Security Key (wstoken) hoặc tài khoản FIT Moodle.',
      };
    }
    const auth = this.getAuthConfig();
    const transport = this.createTransport(auth);
    const client = new Client(
      { name: 'ustodate-mcp-test', version: '1.0.0' },
      { capabilities: {} },
    );
    try {
      await client.connect(transport);
      const res = await client.callTool({ name: 'fit_auth_status', arguments: {} });
      const text = extractMcpText(res);
      if (res.isError) {
        return { ok: false, message: text || 'Token hoặc mật khẩu không hợp lệ.' };
      }
      const firstLine = text.split('\n').find((l) => l.trim().length > 0) ?? 'Đã kết nối FIT@HCMUS Moodle.';
      return { ok: true, message: firstLine.replace(/^#+\s*/, '') };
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
      });
      if (res.isError) return null;
      const text = extractMcpText(res);
      return JSON.parse(text) as T;
    } catch {
      return null;
    }
  }

  async sync(): Promise<ConnectorSyncOutput> {
    if (!this.isConfigured()) {
      return { items: [], notes: 'Chưa cấu hình token/tài khoản FIT Moodle' };
    }
    if (!existsSync(this.serverEntryPath)) {
      throw new Error(`Không tìm thấy fit-hcmus-mcp tại ${this.serverEntryPath}`);
    }

    const auth = this.getAuthConfig();
    const transport = this.createTransport(auth);
    const client = new Client(
      { name: 'ustodate-mcp-client', version: '1.0.0' },
      { capabilities: {} },
    );

    const items: RawAcademicItem[] = [];
    const baseUrl = auth.baseUrl ?? 'https://courses.fit.hcmus.edu.vn';

    try {
      await client.connect(transport);

      // 1. Fetch assignments across all enrolled FIT courses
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

      for (const course of assignRes?.courses ?? []) {
        for (const a of course.assignments ?? []) {
          const deadlineIso =
            a.duedate && a.duedate > 0
              ? new Date(a.duedate * 1000).toISOString()
              : undefined;
          const publishedIso = a.timemodified
            ? new Date(a.timemodified * 1000).toISOString()
            : new Date().toISOString();

          items.push({
            externalId: `fit-assign-${a.id}`,
            source: 'FIT_MOODLE',
            title: `[${course.shortname}] ${a.name}`,
            rawContent: (a.intro ?? '')
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim() || `Bài tập môn ${course.fullname}`,
            courseCode: course.shortname,
            publishedAt: publishedIso,
            deadlineAt: deadlineIso,
            sourceUrl: `${baseUrl}/mod/assign/view.php?id=${a.cmid}`,
            preDetectedCategory: 'DEADLINE',
            tags: ['FIT Moodle', course.shortname],
          });
        }
      }

      // 2. Fetch upcoming timeline events (quizzes, etc.)
      const nowSec = Math.floor(Date.now() / 1000);
      const eventsRes = await this.callWsJson<{
        events?: Array<{
          id: number;
          name: string;
          description?: string;
          timesort?: number;
          timestart?: number;
          url?: string;
          course?: { fullname?: string; shortname?: string };
        }>;
      }>(client, 'core_calendar_get_action_events_by_timesort', {
        timesortfrom: nowSec - 86400,
        timesortto: nowSec + 45 * 86400,
        limitnum: 30,
      });

      for (const ev of eventsRes?.events ?? []) {
        const ts = ev.timesort || ev.timestart;
        if (!ts) continue;
        const iso = new Date(ts * 1000).toISOString();
        const shortname = ev.course?.shortname;
        items.push({
          externalId: `fit-ev-${ev.id}`,
          source: 'FIT_MOODLE',
          title: shortname ? `[${shortname}] ${ev.name}` : ev.name,
          rawContent: (ev.description ?? '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim() || ev.name,
          courseCode: shortname,
          publishedAt: iso,
          deadlineAt: iso,
          sourceUrl: ev.url ?? baseUrl,
          preDetectedCategory: 'DEADLINE',
          tags: ['FIT Moodle', ...(shortname ? [shortname] : [])],
        });
      }

      // 3. Fetch Moodle notifications (lecturer posts / grading alerts)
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
          limit: 15,
          offset: 0,
        });

        for (const n of notifRes?.notifications ?? []) {
          const cleanBody = (n.fullmessagehtml ?? n.smallmessage ?? '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          items.push({
            externalId: `fit-notif-${n.id}`,
            source: 'FIT_MOODLE',
            title: n.subject || `Thông báo FIT Moodle #${n.id}`,
            rawContent: cleanBody || n.subject || '',
            publishedAt: new Date(n.timecreated * 1000).toISOString(),
            sourceUrl: n.contexturl ?? baseUrl,
            tags: ['FIT Moodle', 'Thông báo'],
          });
        }
      }

      return { items };
    } finally {
      await client.close().catch(() => {});
    }
  }
}
