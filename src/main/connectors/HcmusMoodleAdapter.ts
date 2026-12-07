import { createRequire } from 'node:module';
import type { RawAcademicItem } from '../../shared/types';
import type { IngestionPipeline } from '../pipeline/IngestionPipeline';
import type { ConnectorSyncOutput, ISourceConnector } from './ISourceConnector';

const nodeRequire = createRequire(import.meta.url);

export interface HcmusMoodleConfig {
  baseUrl?: string;
  token?: string;
  icsUrl?: string;
  sessionConnected?: boolean;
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

function unescapeIcsText(raw: string): string {
  return raw
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseIcsDateTime(raw?: string): string | undefined {
  if (!raw) return undefined;
  const clean = raw.trim().replace(/^.*:/, '');
  const fullUtc = clean.match(
    /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/i,
  );
  if (fullUtc) {
    return new Date(
      Date.UTC(
        Number(fullUtc[1]),
        Number(fullUtc[2]) - 1,
        Number(fullUtc[3]),
        Number(fullUtc[4]),
        Number(fullUtc[5]),
        Number(fullUtc[6]),
      ),
    ).toISOString();
  }
  const fullLocal = clean.match(
    /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/,
  );
  if (fullLocal) {
    return `${fullLocal[1]}-${fullLocal[2]}-${fullLocal[3]}T${fullLocal[4]}:${fullLocal[5]}:${fullLocal[6]}+07:00`;
  }
  const dateOnly = clean.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dateOnly) {
    return `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}T23:55:00+07:00`;
  }
  return undefined;
}

/**
 * Parses Moodle's personal iCalendar export feed (/calendar/export.php -> .ics URL),
 * which works across all HCMUS faculties even when Mobile Web Service tokens are disabled.
 */
export function parseMoodleIcsCalendar(
  icsText: string,
  baseUrl = 'https://courses.hcmus.edu.vn',
): RawAcademicItem[] {
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1);
  const items: RawAcademicItem[] = [];

  for (const block of blocks) {
    const body = block.split(/END:VEVENT/i)[0] ?? '';
    const lines = body.split(/\r?\n/).filter(Boolean);
    const props = new Map<string, string>();
    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx <= 0) continue;
      const key = line.slice(0, colonIdx).split(';')[0].trim().toUpperCase();
      const val = line.slice(colonIdx + 1).trim();
      props.set(key, val);
    }

    const summaryRaw = props.get('SUMMARY');
    if (!summaryRaw) continue;

    const uid = props.get('UID') || `ics-${summaryRaw.slice(0, 24)}`;
    const summary = unescapeIcsText(summaryRaw);
    const description = unescapeIcsText(props.get('DESCRIPTION') || summary);
    const categories = unescapeIcsText(props.get('CATEGORIES') || '');
    const startIso = parseIcsDateTime(props.get('DTSTART'));
    const endIso = parseIcsDateTime(props.get('DTEND'));
    const deadlineIso = endIso ?? startIso;
    const url = props.get('URL') || baseUrl;

    const codeMatch = `${categories} ${summary}`.match(
      /\b([A-Z]{2,4}\d{4,6}[A-Z]?)\b/i,
    );
    const courseCode = codeMatch
      ? codeMatch[1].toUpperCase()
      : categories || undefined;

    items.push({
      externalId: `moodle-ics-${uid}`,
      source: 'HCMUS_MOODLE',
      title:
        courseCode && !summary.toUpperCase().includes(courseCode)
          ? `[${courseCode}] ${summary}`
          : summary,
      rawContent: description || summary,
      courseCode,
      publishedAt: startIso ?? deadlineIso ?? new Date().toISOString(),
      deadlineAt: deadlineIso,
      sourceUrl: url,
      preDetectedCategory: 'DEADLINE',
      tags: ['Moodle', ...(courseCode ? [courseCode] : [])],
    });
  }

  return items;
}

interface HarvestedMoodleResult {
  loggedIn: boolean;
  courseCount: number;
  rawItems: RawAcademicItem[];
}

/**
 * First-class Moodle connector for ALL HCMUS faculties:
 * 1) 1-Click Interactive Browser Login ('persist:hcmus-moodle') via Moodle's logged-in web AJAX + DOM;
 * 2) Personal iCalendar (.ics) URL from /calendar/export.php;
 * 3) Optional Mobile Web Service wstoken when enabled.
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
    return Boolean(
      cfg.icsUrl?.trim() || cfg.token?.trim() || cfg.sessionConnected,
    );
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

  private async fetchIcsItems(
    icsUrl: string,
    baseUrl: string,
  ): Promise<RawAcademicItem[]> {
    const res = await this.fetchImpl(icsUrl.trim(), {
      signal: AbortSignal.timeout(12_000),
      headers: {
        'User-Agent': 'USTODATE/1.0 (HCMUS Student Academic Assistant)',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} khi tải lịch .ics Moodle`);
    }
    const text = await res.text();
    if (!text.includes('BEGIN:VCALENDAR')) {
      throw new Error('Đường dẫn không trả về dữ liệu lịch .ics hợp lệ');
    }
    return parseMoodleIcsCalendar(text, baseUrl);
  }

  private async harvestFromBrowserWindow(
    win: import('electron').BrowserWindow,
    baseUrl: string,
  ): Promise<HarvestedMoodleResult> {
    if (win.isDestroyed()) {
      return { loggedIn: false, courseCount: 0, rawItems: [] };
    }
    const url = win.webContents.getURL();
    if (!url.startsWith('http') || url.includes('/login/')) {
      return { loggedIn: false, courseCount: 0, rawItems: [] };
    }

    try {
      const payload = (await win.webContents.executeJavaScript(`
        (async () => {
          const isGuest =
            document.body?.classList.contains('notloggedin') ||
            Boolean(document.querySelector('.loginform, input[name="password"]'));
          const sesskey = window.M && window.M.cfg ? window.M.cfg.sesskey : '';
          if (isGuest || !sesskey) {
            return { loggedIn: false, courseCount: 0, events: [], notifications: [] };
          }

          const nowSec = Math.floor(Date.now() / 1000);
          let courses = [];
          let events = [];
          let notifications = [];

          try {
            const ajaxRes = await fetch('/lib/ajax/service.php?sesskey=' + encodeURIComponent(sesskey), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'same-origin',
              body: JSON.stringify([
                {
                  index: 0,
                  methodname: 'core_course_get_enrolled_courses_by_timeline_classification',
                  args: { offset: 0, limit: 30, classification: 'inprogress', sort: 'fullname' }
                },
                {
                  index: 1,
                  methodname: 'core_calendar_get_action_events_by_timesort',
                  args: { timesortfrom: nowSec - 7 * 86400, timesortto: nowSec + 60 * 86400, limitnum: 40 }
                },
                {
                  index: 2,
                  methodname: 'core_calendar_get_calendar_upcoming_view',
                  args: { courseid: 1, categoryid: 0 }
                }
              ])
            });
            if (ajaxRes.ok) {
              const arr = await ajaxRes.json();
              if (arr?.[0]?.error === false && Array.isArray(arr[0]?.data?.courses)) {
                courses = arr[0].data.courses;
              }
              if (arr?.[1]?.error === false && Array.isArray(arr[1]?.data?.events)) {
                events.push(...arr[1].data.events);
              }
              if (arr?.[2]?.error === false && Array.isArray(arr[2]?.data?.events)) {
                events.push(...arr[2].data.events);
              }
            }
          } catch {}

          // DOM fallback for visible timeline/calendar items
          document.querySelectorAll('[data-region="event-list-item"], .eventlist .event').forEach((el, idx) => {
            const link = el.querySelector('a[href]');
            const name = (el.querySelector('[data-region="event-name"], .name, h6, h5')?.textContent || link?.textContent || '').trim();
            if (name && name.length >= 4) {
              events.push({
                id: 'dom-' + idx + '-' + name.slice(0, 16),
                name,
                url: link ? link.href : '',
                description: (el.textContent || '').trim(),
                timesort: Math.floor(Date.now() / 1000) + 86400
              });
            }
          });

          const courseCount = courses.length || document.querySelectorAll('.course-listitem, [data-region="course-content"], .dashboard-card').length;
          return { loggedIn: true, courseCount, events, notifications };
        })();
      `)) as {
        loggedIn: boolean;
        courseCount: number;
        events?: Array<{
          id: string | number;
          name: string;
          description?: string;
          timesort?: number;
          timestart?: number;
          url?: string;
          course?: { fullname?: string; shortname?: string };
        }>;
      };

      if (!payload?.loggedIn) {
        return { loggedIn: false, courseCount: 0, rawItems: [] };
      }

      const seen = new Set<string>();
      const rawItems: RawAcademicItem[] = [];
      for (const ev of payload.events ?? []) {
        const extId = `hcmus-moodle-web-${ev.id}`;
        if (seen.has(extId) || !ev.name) continue;
        seen.add(extId);
        const ts = ev.timesort || ev.timestart;
        const iso = ts ? new Date(ts * 1000).toISOString() : new Date().toISOString();
        const shortname = ev.course?.shortname;
        rawItems.push({
          externalId: extId,
          source: 'HCMUS_MOODLE',
          title: shortname ? `[${shortname}] ${ev.name}` : ev.name,
          rawContent: stripHtmlTags(ev.description ?? '') || ev.name,
          courseCode: shortname,
          publishedAt: iso,
          deadlineAt: iso,
          sourceUrl: ev.url || baseUrl,
          preDetectedCategory: 'DEADLINE',
          tags: ['Moodle', ...(shortname ? [shortname] : [])],
        });
      }

      return {
        loggedIn: true,
        courseCount: payload.courseCount ?? 0,
        rawItems,
      };
    } catch {
      return { loggedIn: false, courseCount: 0, rawItems: [] };
    }
  }

  async openInteractiveMoodleWindow(
    pipeline: IngestionPipeline,
    onSessionSaved?: (connected: boolean) => void,
  ): Promise<{ ok: boolean; message: string }> {
    const baseUrl = normalizeMoodleUrl(this.getConfig().baseUrl);
    const electron = nodeRequire('electron') as typeof import('electron');
    const win = new electron.BrowserWindow({
      width: 1180,
      height: 780,
      title: `Đăng nhập Moodle (${baseUrl}) — USTODATE`,
      webPreferences: {
        partition: 'persist:hcmus-moodle',
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    await win.loadURL(`${baseUrl}/my/`);

    return new Promise((resolve) => {
      let loggedIn = false;
      let courseCount = 0;
      let totalSynced = 0;

      const scan = async () => {
        if (win.isDestroyed()) return;
        const res = await this.harvestFromBrowserWindow(win, baseUrl);
        if (!res.loggedIn) return;

        loggedIn = true;
        courseCount = Math.max(courseCount, res.courseCount);
        onSessionSaved?.(true);

        if (res.rawItems.length > 0) {
          for (const raw of res.rawItems) {
            const ctx = await pipeline.ingest(raw);
            if (!ctx.shouldStop) totalSynced++;
          }
        }

        if (!win.isDestroyed()) {
          win.setTitle(
            courseCount === 0 && totalSynced === 0
              ? `✓ Đã kết nối Moodle (0 khóa học trên trang này) — Có thể đóng cửa sổ`
              : `✓ Đã kết nối Moodle (${courseCount} môn, ${totalSynced} hạn nộp) — Có thể đóng cửa sổ`,
          );
        }
      };

      win.webContents.on('did-finish-load', () => {
        setTimeout(() => void scan(), 1200);
      });
      const timer = setInterval(() => {
        void scan();
      }, 3500);

      win.on('closed', () => {
        clearInterval(timer);
        if (loggedIn && courseCount === 0 && totalSynced === 0) {
          resolve({
            ok: true,
            message: `Đã kết nối ${baseUrl}, nhưng tài khoản hiện có 0 khóa học/bài tập trên trang này. Nếu giảng viên không dùng Moodle, bạn cứ bỏ qua bước này.`,
          });
          return;
        }
        if (loggedIn) {
          resolve({
            ok: true,
            message: `Đã kết nối Moodle (${courseCount} khóa học, đồng bộ ${totalSynced} hạn nộp).`,
          });
          return;
        }
        resolve({
          ok: false,
          message: 'Chưa hoàn tất đăng nhập Moodle.',
        });
      });
    });
  }

  async testConnection(): Promise<{ ok: boolean; message: string }> {
    const cfg = this.getConfig();
    const baseUrl = normalizeMoodleUrl(cfg.baseUrl);

    if (cfg.icsUrl?.trim()) {
      try {
        const items = await this.fetchIcsItems(cfg.icsUrl, baseUrl);
        return {
          ok: true,
          message: `Đọc được ${items.length} sự kiện/hạn nộp từ lịch .ics Moodle.`,
        };
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof Error ? err.message : 'Không tải được link lịch .ics.',
        };
      }
    }

    if (cfg.token?.trim()) {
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
            err instanceof Error ? err.message : 'Không kết nối được Moodle.',
        };
      }
    }

    if (cfg.sessionConnected) {
      return {
        ok: true,
        message: `Phiên đăng nhập trình duyệt Moodle (${baseUrl}) đang hoạt động.`,
      };
    }

    return {
      ok: false,
      message: 'Bấm "Đăng nhập Moodle" hoặc dán link Xuất lịch (.ics).',
    };
  }

  async sync(): Promise<ConnectorSyncOutput> {
    if (!this.isConfigured()) {
      return { items: [], notes: 'Moodle chưa kết nối (tùy chọn)' };
    }

    const cfg = this.getConfig();
    const baseUrl = normalizeMoodleUrl(cfg.baseUrl);
    const items: RawAcademicItem[] = [];
    const seenIds = new Set<string>();

    // 1. Optional personal .ics calendar export URL
    if (cfg.icsUrl?.trim()) {
      const icsItems = await this.fetchIcsItems(cfg.icsUrl, baseUrl);
      for (const it of icsItems) {
        if (!seenIds.has(it.externalId)) {
          seenIds.add(it.externalId);
          items.push(it);
        }
      }
    }

    // 2. Optional Mobile Web Service REST API (if token provided)
    if (cfg.token?.trim()) {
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
          seenIds.add(extId);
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
            const extId = `hcmus-notif-${n.id}`;
            if (seenIds.has(extId)) continue;
            seenIds.add(extId);
            const cleanBody = stripHtmlTags(
              n.fullmessagehtml ?? n.smallmessage ?? '',
            );
            items.push({
              externalId: extId,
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
    }

    // 3. Silent persisted browser-session harvest (zero residual windows)
    if (
      items.length === 0 &&
      cfg.sessionConnected &&
      Boolean(process.versions.electron)
    ) {
      try {
        const electron = nodeRequire('electron') as typeof import('electron');
        if (electron?.BrowserWindow) {
          const hiddenWin = new electron.BrowserWindow({
            show: false,
            width: 1024,
            height: 700,
            webPreferences: {
              partition: 'persist:hcmus-moodle',
              contextIsolation: true,
              nodeIntegration: false,
            },
          });
          try {
            await hiddenWin.loadURL(`${baseUrl}/my/`);
            await new Promise((r) => setTimeout(r, 3000));
            const harvested = await this.harvestFromBrowserWindow(
              hiddenWin,
              baseUrl,
            );
            for (const it of harvested.rawItems) {
              if (!seenIds.has(it.externalId)) {
                seenIds.add(it.externalId);
                items.push(it);
              }
            }
          } finally {
            if (!hiddenWin.isDestroyed()) hiddenWin.destroy();
          }
        }
      } catch {
        // Non-fatal silent background check
      }
    }

    return { items };
  }
}
