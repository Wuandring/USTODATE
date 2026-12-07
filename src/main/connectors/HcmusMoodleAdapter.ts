import type { RawAcademicItem } from '../../shared/types';
import type { ConnectorSyncOutput, ISourceConnector } from './ISourceConnector';

export interface HcmusMoodleConfig {
  baseUrl?: string;
  token?: string;
}

function normalizeMoodleUrl(url?: string): string {
  const clean = (url ?? '').trim().replace(/\/+$/, '');
  return clean || 'https://courses.hcmus.edu.vn';
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * First-class Moodle Mobile Web Service adapter for ALL HCMUS faculties
 * (defaulting to https://courses.hcmus.edu.vn, without requiring FIT-specific servers).
 */
export class HcmusMoodleAdapter implements ISourceConnector {
  readonly source = 'HCMUS_MOODLE' as const;
  readonly label = 'Moodle Trường (courses.hcmus.edu.vn)';

  constructor(
    private readonly getConfig: () => HcmusMoodleConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  isConfigured(): boolean {
    const cfg = this.getConfig();
    return Boolean(cfg.token?.trim());
  }

  private async callRest<T>(
    wsfunction: string,
    params: Record<string, string | number> = {},
  ): Promise<T & { exception?: string; message?: string }> {
    const cfg = this.getConfig();
    const baseUrl = normalizeMoodleUrl(cfg.baseUrl);
    const token = cfg.token?.trim() ?? '';

    const search = new URLSearchParams({
      wstoken: token,
      wsfunction,
      moodlewsrestformat: 'json',
    });
    for (const [k, v] of Object.entries(params)) {
      search.set(k, String(v));
    }

    const res = await this.fetchImpl(
      `${baseUrl}/webservice/rest/server.php?${search.toString()}`,
      {
        signal: AbortSignal.timeout(12_000),
        headers: {
          'User-Agent': 'USTODATE/1.0 (HCMUS Student Academic Assistant)',
        },
      },
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} từ ${baseUrl}`);
    }
    return (await res.json()) as T & { exception?: string; message?: string };
  }

  async testConnection(): Promise<{ ok: boolean; message: string }> {
    if (!this.isConfigured()) {
      return {
        ok: false,
        message: 'Chưa có Security Key (wstoken) từ Moodle Trường.',
      };
    }

    try {
      const info = await this.callRest<{
        sitename?: string;
        fullname?: string;
        username?: string;
      }>('core_webservice_get_site_info');

      if (info.exception) {
        return {
          ok: false,
          message: info.message || 'Token Moodle Trường không hợp lệ.',
        };
      }

      const who = info.fullname || info.username || 'Sinh viên';
      const site = info.sitename || 'Moodle HCMUS';
      return {
        ok: true,
        message: `${site} — ${who}`,
      };
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error ? err.message : 'Không kết nối được Moodle Trường.',
      };
    }
  }

  async sync(): Promise<ConnectorSyncOutput> {
    if (!this.isConfigured()) {
      return { items: [], notes: 'Chưa cấu hình token Moodle Trường' };
    }

    const cfg = this.getConfig();
    const baseUrl = normalizeMoodleUrl(cfg.baseUrl);
    const items: RawAcademicItem[] = [];
    const seenIds = new Set<string>();

    // 1. Enrolled course assignments
    const assignData = await this.callRest<{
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
    }>('mod_assign_get_assignments');

    if (!assignData.exception) {
      for (const course of assignData.courses ?? []) {
        for (const a of course.assignments ?? []) {
          const extId = `hcmus-assign-${a.id}`;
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
            source: 'HCMUS_MOODLE',
            title: `[${course.shortname}] ${a.name}`,
            rawContent:
              stripHtmlTags(a.intro ?? '') || `Bài tập môn ${course.fullname}`,
            courseCode: course.shortname,
            publishedAt: publishedIso,
            deadlineAt: deadlineIso,
            sourceUrl: `${baseUrl}/mod/assign/view.php?id=${a.cmid}`,
            preDetectedCategory: 'DEADLINE',
            tags: ['Moodle Trường', course.shortname],
          });
        }
      }
    }

    // 2. Upcoming timeline action events (quizzes, forums, etc.)
    const nowSec = Math.floor(Date.now() / 1000);
    const eventsData = await this.callRest<{
      events?: Array<{
        id: number;
        name: string;
        description?: string;
        timesort?: number;
        timestart?: number;
        url?: string;
        course?: { fullname?: string; shortname?: string };
      }>;
    }>('core_calendar_get_action_events_by_timesort', {
      timesortfrom: nowSec - 86400,
      timesortto: nowSec + 45 * 86400,
      limitnum: 30,
    });

    if (!eventsData.exception) {
      for (const ev of eventsData.events ?? []) {
        const ts = ev.timesort || ev.timestart;
        if (!ts) continue;
        const extId = `hcmus-ev-${ev.id}`;
        if (seenIds.has(extId)) continue;
        const iso = new Date(ts * 1000).toISOString();
        const shortname = ev.course?.shortname;
        items.push({
          externalId: extId,
          source: 'HCMUS_MOODLE',
          title: shortname ? `[${shortname}] ${ev.name}` : ev.name,
          rawContent: stripHtmlTags(ev.description ?? '') || ev.name,
          courseCode: shortname,
          publishedAt: iso,
          deadlineAt: iso,
          sourceUrl: ev.url ?? baseUrl,
          preDetectedCategory: 'DEADLINE',
          tags: ['Moodle Trường', ...(shortname ? [shortname] : [])],
        });
      }
    }

    // 3. Recent popup notifications (course updates / grades)
    const siteInfo = await this.callRest<{ userid?: number }>(
      'core_webservice_get_site_info',
    );
    if (!siteInfo.exception && siteInfo.userid) {
      const notifData = await this.callRest<{
        notifications?: Array<{
          id: number;
          subject?: string;
          smallmessage?: string;
          fullmessagehtml?: string;
          timecreated: number;
          contexturl?: string;
        }>;
      }>('message_popup_get_popup_notifications', {
        useridto: siteInfo.userid,
        limit: 15,
        offset: 0,
      });

      if (!notifData.exception) {
        for (const n of notifData.notifications ?? []) {
          const cleanBody = stripHtmlTags(
            n.fullmessagehtml ?? n.smallmessage ?? '',
          );
          items.push({
            externalId: `hcmus-notif-${n.id}`,
            source: 'HCMUS_MOODLE',
            title: n.subject || `Thông báo Moodle #${n.id}`,
            rawContent: cleanBody || n.subject || '',
            publishedAt: new Date(n.timecreated * 1000).toISOString(),
            sourceUrl: n.contexturl ?? baseUrl,
            tags: ['Moodle Trường', 'Thông báo'],
          });
        }
      }
    }

    return { items };
  }
}
