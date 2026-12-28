import { withBackgroundWindow, delay, loadPage } from './BackgroundWindow';
import { createRequire } from 'node:module';
import type { RawAcademicItem } from '../../shared/types';
import type { IngestionPipeline } from '../pipeline/IngestionPipeline';
import type { ConnectorSyncOutput, ISourceConnector } from './ISourceConnector';
import {
  buildCanonicalMoodleExternalId,
  cleanMoodleTitle,
  decodeHtmlEntities,
  dedupMoodleRawItems,
  inferMoodleSourceFromUrl,
  isNonDeadlineMoodleEvent,
  resolveMoodleDeadlineEpochSec,
  stripHtmlAndDecode,
} from './moodleEventUtils';

const nodeRequire = createRequire(import.meta.url);

export type MoodleSourceType = 'HCMUS_MOODLE' | 'FIT_MOODLE';

export interface HcmusMoodleConfig {
  baseUrl?: string;
  token?: string;
  icsUrl?: string;
  sessionConnected?: boolean;
}

export interface MoodleAdapterOptions {
  source?: MoodleSourceType;
  label?: string;
  partition?: string;
}

interface MoodleEventCandidate {
  id: string | number;
  name: string;
  description?: string;
  timesort?: number;
  timestart?: number;
  timeduration?: number;
  timemodified?: number;
  eventtype?: string;
  url?: string;
  course?: { fullname?: string; shortname?: string };
}

function normalizeMoodleUrl(url?: string, source?: MoodleSourceType): string {
  const fallback =
    source === 'FIT_MOODLE'
      ? 'https://courses.fit.hcmus.edu.vn'
      : 'https://courses.hcmus.edu.vn';
  const clean = (url ?? '').trim().replace(/\/+$/, '');
  return clean || fallback;
}

function stripHtmlTags(html: string): string {
  return stripHtmlAndDecode(html);
}

function unescapeIcsText(raw: string): string {
  return decodeHtmlEntities(
    raw
      .replace(/\\n/gi, '\n')
      .replace(/\\,/g, ',')
      .replace(/\\;/g, ';')
      .replace(/\\\\/g, '\\')
      .trim(),
  );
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
  source: MoodleSourceType = 'HCMUS_MOODLE',
  icsUrlHint?: string,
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
    const rawSummary = unescapeIcsText(summaryRaw);
    if (isNonDeadlineMoodleEvent(undefined, rawSummary)) continue;

    const cleanTitle = cleanMoodleTitle(rawSummary);
    const description = unescapeIcsText(props.get('DESCRIPTION') || cleanTitle);
    const categories = unescapeIcsText(props.get('CATEGORIES') || '');
    const startIso = parseIcsDateTime(props.get('DTSTART'));
    const endIso = parseIcsDateTime(props.get('DTEND'));
    const deadlineIso = endIso ?? startIso;
    const rawUrl = props.get('URL');
    const effectiveSource = inferMoodleSourceFromUrl(
      icsUrlHint || rawUrl || uid || baseUrl,
      source,
    );
    const effectiveBaseUrl =
      effectiveSource === 'FIT_MOODLE' &&
      baseUrl.includes('courses.hcmus.edu.vn') &&
      !baseUrl.includes('fit.')
        ? 'https://courses.fit.hcmus.edu.vn'
        : baseUrl;
    const url = rawUrl || effectiveBaseUrl;

    const codeMatch = `${categories} ${rawSummary}`.match(
      /\b([A-Z]{2,4}\d{4,6}[A-Z]?)\b/i,
    );
    const trimmedCat = categories.trim();
    const courseCode =
      trimmedCat || (codeMatch ? codeMatch[1].toUpperCase() : undefined);

    const externalId = buildCanonicalMoodleExternalId({
      source: effectiveSource,
      url,
      courseCode,
      cleanTitle,
      fallbackId: uid,
    });

    items.push({
      externalId,
      source: effectiveSource,
      title:
        courseCode && !cleanTitle.toUpperCase().includes(courseCode.toUpperCase())
          ? `[${courseCode}] ${cleanTitle}`
          : cleanTitle,
      rawContent: description || cleanTitle,
      courseCode,
      publishedAt: startIso ?? deadlineIso ?? new Date().toISOString(),
      deadlineAt: deadlineIso,
      sourceUrl: url,
      preDetectedCategory: 'DEADLINE',
      tags: [
        effectiveSource === 'FIT_MOODLE' ? 'Moodle Khoa CNTT' : 'Moodle Trường',
        ...(courseCode ? [courseCode] : []),
      ],
    });
  }

  return dedupMoodleRawItems(items);
}

interface HarvestedMoodleResult {
  calendarRead?: boolean;
  loggedIn: boolean;
  courseCount: number;
  rawItems: RawAcademicItem[];
  discoveredIcsUrl?: string;
}

/**
 * Unified Moodle connector supporting 3 resilient strategies:
 * 1) 1-Click Interactive Browser Login ('persist:hcmus-moodle' / 'persist:hcmus-moodle-fit') via Moodle's logged-in web AJAX & DOM;
 * 2) Personal iCalendar (.ics) URL from /calendar/export.php;
 * 3) Mobile Web Service wstoken REST API (with automatic accessexception fallback).
 */
export class HcmusMoodleAdapter implements ISourceConnector {
  readonly source: MoodleSourceType;
  readonly label: string;
  private readonly partition: string;

  constructor(
    private readonly getConfig: () => HcmusMoodleConfig,
    private readonly fetchImpl: typeof fetch = fetch,
    options: MoodleAdapterOptions = {},
  ) {
    this.source = options.source ?? 'HCMUS_MOODLE';
    this.label = options.label ?? 'Moodle Trường (courses.hcmus.edu.vn)';
    this.partition = options.partition ?? 'persist:hcmus-moodle';
  }

  isConfigured(): boolean {
    const cfg = this.getConfig();
    return Boolean(
      cfg.icsUrl?.trim() || cfg.token?.trim() || cfg.sessionConnected,
    );
  }

  private async callRest<T>(
    wsfunction: string,
    params: Record<string, string | number> = {},
  ): Promise<T & { exception?: string; errorcode?: string; message?: string }> {
    const cfg = this.getConfig();
    const baseUrl = normalizeMoodleUrl(cfg.baseUrl, this.source);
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
    return (await res.json()) as T & {
      exception?: string;
      errorcode?: string;
      message?: string;
    };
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
    return parseMoodleIcsCalendar(text, baseUrl, this.source, icsUrl);
  }

  private async harvestFromBrowserWindow(
    win: import('electron').BrowserWindow,
    baseUrl: string,
  ): Promise<HarvestedMoodleResult> {
    if (win.isDestroyed()) {
      return { loggedIn: false, courseCount: 0, rawItems: [] };
    }
    const url = win.webContents.getURL();
    if (!url.startsWith('http') || new URL(url).origin !== new URL(baseUrl).origin || url.includes('/login/')) {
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
            return { loggedIn: false, courseCount: 0, events: [], discoveredIcsUrl: '' };
          }

          const nowSec = Math.floor(Date.now() / 1000);
          let courses = [];
          let events = [];
          let calendarRead = false;
          let notifications = [];
          const userId = Number(window.M.cfg.userid);

          // Normalize AJAX event URL (action.url / viewurl / url) and capture timeduration
          const pushAjaxEvents = (list) => {
            for (const ev of list) {
              events.push({
                id: ev.id,
                name: ev.name,
                description: ev.description,
                timesort: ev.timesort,
                timestart: ev.timestart,
                timeduration: ev.timeduration,
                timemodified: ev.timemodified,
                eventtype: ev.eventtype,
                url: (ev.action && ev.action.url) || ev.viewurl || ev.url || '',
                course: ev.course
              });
            }
          };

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
                  args: { timesortfrom: nowSec - 7 * 86400, timesortto: nowSec + 60 * 86400, limitnum: 100 }
                },
                {
                  index: 2,
                  methodname: 'core_calendar_get_calendar_upcoming_view',
                  args: { courseid: 1, categoryid: 0 }
                },
                ...(userId > 0 ? [{
                  index: 3,
                  methodname: 'message_popup_get_popup_notifications',
                  args: { useridto: userId, limit: 50, offset: 0 }
                }] : [])
              ])
            });
            if (ajaxRes.ok) {
              const arr = await ajaxRes.json();
              if (arr?.[0]?.error === false && Array.isArray(arr[0]?.data?.courses)) {
                courses = arr[0].data.courses;
              }
              if (arr?.[3]?.error === false && Array.isArray(arr[3]?.data?.notifications)) {
                notifications = arr[3].data.notifications;
              }
              if (arr?.[1]?.error === false && Array.isArray(arr[1]?.data?.events)) {
                calendarRead = true;
                pushAjaxEvents(arr[1].data.events);
              }
              if (arr?.[2]?.error === false && Array.isArray(arr[2]?.data?.events)) {
                calendarRead = true;
                pushAjaxEvents(arr[2].data.events);
              }
            }
          } catch {}

          // Extract exact Unix timestamp + HH:mm from DOM ONLY when AJAX returned 0 events
          const parseDomRoot = (root) => {
            root.querySelectorAll('[data-region="event-list-item"], .eventlist .event, [data-type="event"]').forEach((el, idx) => {
              const link = el.querySelector('a[href*="/mod/"], a[href*="/course/view"]');
              const name = (el.querySelector('[data-region="event-name"], .name, h6, h5, h3')?.textContent || link?.textContent || '').trim();
              if (!name || name.length < 4) return;
              const timeLink = el.querySelector('a[href*="time="]');
              const timeMatch = timeLink ? timeLink.href.match(/[?&]time=(\\d{9,11})/) : null;
              const rawTimeAttr = el.querySelector('[data-timestamp]')?.getAttribute('data-timestamp');
              let ts = rawTimeAttr ? Number(rawTimeAttr) : (timeMatch ? Number(timeMatch[1]) : 0);
              if (!ts || Number.isNaN(ts)) return;

              // If DOM link only gave calendar-day midnight timestamp, overlay HH:mm clock time from card text
              const cardText = (el.textContent || '').replace(/\\s+/g, ' ').trim();
              if (!rawTimeAttr && timeMatch) {
                const hhmmMatch = cardText.match(/\\b(\\d{1,2}):(\\d{2})(?:\\s*(AM|PM))?\\b/i);
                if (hhmmMatch) {
                  let hh = Number(hhmmMatch[1]);
                  const mm = Number(hhmmMatch[2]);
                  const ampm = hhmmMatch[3]?.toUpperCase();
                  if (ampm === 'PM' && hh < 12) hh += 12;
                  if (ampm === 'AM' && hh === 12) hh = 0;
                  const dayYmd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(ts * 1000));
                  const parsedMs = Date.parse(dayYmd + 'T' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ':00+07:00');
                  if (!Number.isNaN(parsedMs)) ts = Math.floor(parsedMs / 1000);
                }
              }

              const evId = el.getAttribute('data-event-id') || ('dom-' + ts + '-' + idx);
              const evType = el.getAttribute('data-event-eventtype') || '';
              events.push({
                id: evId,
                name,
                eventtype: evType,
                url: link ? link.href : '',
                description: cardText,
                timesort: ts
              });
            });
          };

          if (events.length === 0) {
            parseDomRoot(document);
          }

          if (events.length === 0) {
            try {
              const calRes = await fetch('/calendar/view.php?view=upcoming', { credentials: 'same-origin' });
              if (calRes.ok) {
                const calHtml = await calRes.text();
                const doc = new DOMParser().parseFromString(calHtml, 'text/html');
                parseDomRoot(doc);
              }
            } catch {}
          }

          // Auto-discover generated .ics export URL if user is on /calendar/export.php
          let discoveredIcsUrl = '';
          const bodyMatch = (document.body?.innerText || document.body?.innerHTML || '').match(
            /https?:\\/\\/[^\\s"'<>]+\\/calendar\\/export_execute\\.php[^\\s"'<>]+/i
          );
          if (bodyMatch) discoveredIcsUrl = bodyMatch[0];

          const courseCount = courses.length || document.querySelectorAll('.course-listitem, [data-region="course-content"], .dashboard-card').length;
          return { loggedIn: true, courseCount, events, discoveredIcsUrl, notifications, calendarRead: calendarRead || events.length > 0 };
        })();
      `)) as {
        loggedIn: boolean;
        courseCount: number;
        events?: MoodleEventCandidate[];
        calendarRead: boolean;
        notifications?: Array<{ id: number; subject?: string; smallmessage?: string;
          fullmessagehtml?: string; timecreated: number; contexturl?: string }>;
        discoveredIcsUrl?: string;
      };

      if (!payload?.loggedIn) {
        return { loggedIn: false, courseCount: 0, rawItems: [] };
      }

      const rawItems: RawAcademicItem[] = [];
      const effectiveSource = inferMoodleSourceFromUrl(
        url || baseUrl,
        this.source,
      );
      const tagPrefix =
        effectiveSource === 'FIT_MOODLE' ? 'Moodle Khoa CNTT' : 'Moodle Trường';

      for (const n of payload.notifications ?? []) {
        if (!n.id || !Number.isFinite(n.timecreated)) continue;
        const title = decodeHtmlEntities(n.subject || 'Thông báo Moodle #' + n.id);
        rawItems.push({
          externalId: (effectiveSource === 'FIT_MOODLE' ? 'fit' : 'hcmus') + '-notif-' + n.id,
          source: effectiveSource, title,
          rawContent: stripHtmlTags(n.fullmessagehtml || n.smallmessage || title),
          publishedAt: new Date(n.timecreated * 1000).toISOString(),
          sourceUrl: n.contexturl || baseUrl, tags: [tagPrefix, 'Thông báo'],
        });
      }
      for (const ev of payload.events ?? []) {
        if (isNonDeadlineMoodleEvent(ev.eventtype, ev.name)) continue;
        const ts = resolveMoodleDeadlineEpochSec(ev);
        if (!ts || !ev.name) continue;

        const cleanTitle = cleanMoodleTitle(ev.name);
        const shortname = ev.course?.shortname
          ? decodeHtmlEntities(ev.course.shortname).trim()
          : undefined;
        const extId = buildCanonicalMoodleExternalId({
          source: effectiveSource,
          url: ev.url,
          courseCode: shortname,
          cleanTitle,
          fallbackId: ev.id,
        });

        const deadlineIso = new Date(ts * 1000).toISOString();
        const publishedIso = ev.timemodified
          ? new Date(ev.timemodified * 1000).toISOString()
          : new Date().toISOString();

        rawItems.push({
          externalId: extId,
          source: effectiveSource,
          title:
            shortname && !cleanTitle.toUpperCase().includes(shortname.toUpperCase())
              ? `[${shortname}] ${cleanTitle}`
              : cleanTitle,
          rawContent: stripHtmlTags(ev.description ?? '') || cleanTitle,
          courseCode: shortname,
          publishedAt: publishedIso,
          deadlineAt: deadlineIso,
          sourceUrl: ev.url || baseUrl,
          preDetectedCategory: 'DEADLINE',
          tags: [tagPrefix, ...(shortname ? [shortname] : [])],
        });
      }

      return {
        loggedIn: true,
        courseCount: payload.courseCount ?? 0,
        calendarRead: payload.calendarRead,
        rawItems: dedupMoodleRawItems(rawItems),
        discoveredIcsUrl: payload.discoveredIcsUrl || undefined,
      };
    } catch {
      return { loggedIn: false, courseCount: 0, rawItems: [] };
    }
  }

  async openInteractiveMoodleWindow(
    pipeline: IngestionPipeline,
    onSessionSaved?: (connected: boolean, discoveredIcsUrl?: string) => void,
    onReconcileIds?: (activeExternalIds: string[]) => void,
  ): Promise<{ ok: boolean; message: string; discoveredIcsUrl?: string }> {
    const baseUrl = normalizeMoodleUrl(this.getConfig().baseUrl, this.source);
    const electron = nodeRequire('electron') as typeof import('electron');
    const win = new electron.BrowserWindow({
      width: 1180,
      height: 780,
      title: `Đăng nhập Moodle (${baseUrl}) — USTODATE`,
      webPreferences: {
        partition: this.partition,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    await win.loadURL(`${baseUrl}/my/`);

    return new Promise((resolve) => {
      let loggedIn = false;
      let courseCount = 0;
      let totalSynced = 0;
      let capturedIcsUrl: string | undefined;

      const scan = async () => {
        if (win.isDestroyed()) return;
        const res = await this.harvestFromBrowserWindow(win, baseUrl);
        if (!res.loggedIn) return;

        loggedIn = true;
        courseCount = Math.max(courseCount, res.courseCount);
        if (res.discoveredIcsUrl) {
          capturedIcsUrl = res.discoveredIcsUrl;
        }
        onSessionSaved?.(true, capturedIcsUrl);

        for (const raw of res.rawItems) {
          const ctx = await pipeline.ingest(raw);
          if (!ctx.shouldStop) totalSynced++;
        }
        onReconcileIds?.(res.rawItems.map((i) => i.externalId));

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
            discoveredIcsUrl: capturedIcsUrl,
            message: `Đã kết nối ${baseUrl}, nhưng tài khoản hiện có 0 khóa học/bài tập trên trang này.`,
          });
          return;
        }
        if (loggedIn) {
          resolve({
            ok: true,
            discoveredIcsUrl: capturedIcsUrl,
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
    const baseUrl = normalizeMoodleUrl(cfg.baseUrl, this.source);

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

        if (!info.exception) {
          const who = info.fullname || info.username || 'Sinh viên';
          const site = info.sitename || 'Moodle HCMUS';
          return { ok: true, message: `${site} — ${who}` };
        }

        // If core_webservice_get_site_info throws accessexception, probe calendar & assignments directly
        if (
          info.errorcode === 'accessexception' ||
          /accessexception/i.test(info.exception ?? info.message ?? '')
        ) {
          const [assignProbe, calProbe] = await Promise.all([
            this.callRest<{ courses?: unknown[] }>('mod_assign_get_assignments').catch(
              () => null,
            ),
            this.callRest<{ events?: unknown[] }>(
              'core_calendar_get_action_events_by_timesort',
              { limitnum: 5 },
            ).catch(() => null),
          ]);
          if (
            (assignProbe && !assignProbe.exception) ||
            (calProbe && !calProbe.exception)
          ) {
            return {
              ok: true,
              message:
                'Token hợp lệ — đã kết nối danh sách bài tập & lịch Moodle.',
            };
          }
          return {
            ok: false,
            message:
              'Mã này bị Moodle chặn quyền API (thường là mã RSS trên trang Khóa bảo mật). Hãy bấm nút Đăng nhập bằng trình duyệt ngay bên cạnh để đồng bộ trực tiếp không cần mã!',
          };
        }

        return {
          ok: false,
          message: info.message || 'Token Moodle không hợp lệ.',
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
      message: 'Hãy bấm Đăng nhập Moodle hoặc dán link Xuất lịch (.ics).',
    };
  }

  async sync(): Promise<ConnectorSyncOutput> {
    if (!this.isConfigured()) {
      return { items: [], notes: 'Moodle chưa kết nối (tùy chọn)' };
    }

    const cfg = this.getConfig();
    const rawBaseUrl = normalizeMoodleUrl(cfg.baseUrl, this.source);
    const effectiveSource = inferMoodleSourceFromUrl(
      cfg.icsUrl || rawBaseUrl,
      this.source,
    );
    const baseUrl =
      effectiveSource === 'FIT_MOODLE' &&
      rawBaseUrl.includes('courses.hcmus.edu.vn') &&
      !rawBaseUrl.includes('fit.')
        ? 'https://courses.fit.hcmus.edu.vn'
        : rawBaseUrl;
    const items: RawAcademicItem[] = [];
    const seenIds = new Set<string>();
    const sourceTag =
      effectiveSource === 'FIT_MOODLE' ? 'Moodle Khoa CNTT' : 'Moodle Trường';
    const prefix = effectiveSource === 'FIT_MOODLE' ? 'fit' : 'hcmus';
    let anyStrategySucceeded = false;
    let icsFailed = false;
    let sessionIncomplete = false;

    // 1. Optional personal .ics calendar export URL
    if (cfg.icsUrl?.trim()) {
      const icsItems = await this.fetchIcsItems(cfg.icsUrl, baseUrl).catch(() => null);
      icsFailed = icsItems === null;
      anyStrategySucceeded = !icsFailed;
      for (const it of icsItems ?? []) {
        if (!seenIds.has(it.externalId)) {
          seenIds.add(it.externalId);
          items.push(it);
        }
      }
    }

    // 2. Optional Mobile Web Service REST API (resilient if one endpoint returns accessexception)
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
      }>('mod_assign_get_assignments').catch(() => null);

      if (assignData && !assignData.exception) {
        anyStrategySucceeded = true;
        for (const course of assignData.courses ?? []) {
          const shortname = decodeHtmlEntities(course.shortname).trim();
          const fullname = decodeHtmlEntities(course.fullname).trim();
          for (const a of course.assignments ?? []) {
            const cleanTitle = cleanMoodleTitle(a.name);
            const sourceUrl = `${baseUrl}/mod/assign/view.php?id=${a.cmid}`;
            const extId = buildCanonicalMoodleExternalId({
              source: effectiveSource,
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
              source: effectiveSource,
              title:
                shortname && !cleanTitle.toUpperCase().includes(shortname.toUpperCase())
                  ? `[${shortname}] ${cleanTitle}`
                  : cleanTitle,
              rawContent:
                stripHtmlTags(a.intro ?? '') || `Bài tập môn ${fullname}`,
              courseCode: shortname,
              publishedAt: publishedIso,
              deadlineAt: deadlineIso,
              sourceUrl,
              preDetectedCategory: 'DEADLINE',
              tags: [sourceTag, shortname].filter(Boolean),
            });
          }
        }
      }

      const nowSec = Math.floor(Date.now() / 1000);
      const eventsData = await this.callRest<{
        events?: MoodleEventCandidate[];
      }>('core_calendar_get_action_events_by_timesort', {
        timesortfrom: nowSec - 86400,
        timesortto: nowSec + 45 * 86400,
        limitnum: 100,
      }).catch(() => null);

      if (eventsData && !eventsData.exception) {
        anyStrategySucceeded = true;
        for (const ev of eventsData.events ?? []) {
          if (isNonDeadlineMoodleEvent(ev.eventtype, ev.name)) continue;
          const ts = resolveMoodleDeadlineEpochSec(ev);
          if (!ts) continue;
          const cleanTitle = cleanMoodleTitle(ev.name);
          const shortname = ev.course?.shortname
            ? decodeHtmlEntities(ev.course.shortname).trim()
            : undefined;
          const extId = buildCanonicalMoodleExternalId({
            source: effectiveSource,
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
            source: effectiveSource,
            title:
              shortname && !cleanTitle.toUpperCase().includes(shortname.toUpperCase())
                ? `[${shortname}] ${cleanTitle}`
                : cleanTitle,
            rawContent: stripHtmlTags(ev.description ?? '') || cleanTitle,
            courseCode: shortname,
            publishedAt: new Date().toISOString(),
            deadlineAt: deadlineIso,
            sourceUrl: ev.url ?? baseUrl,
            preDetectedCategory: 'DEADLINE',
            tags: [sourceTag, ...(shortname ? [shortname] : [])],
          });
        }
      }

      const siteInfo = await this.callRest<{ userid?: number }>(
        'core_webservice_get_site_info',
      ).catch(() => null);
      if (siteInfo && !siteInfo.exception && siteInfo.userid) {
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
          limit: 50,
          offset: 0,
        }).catch(() => null);

        if (notifData && !notifData.exception) {
          for (const n of notifData.notifications ?? []) {
            const extId = `${prefix}-notif-${n.id}`;
            if (seenIds.has(extId)) continue;
            seenIds.add(extId);
            const cleanSubject = n.subject ? decodeHtmlEntities(n.subject) : '';
            const cleanBody = stripHtmlTags(
              n.fullmessagehtml ?? n.smallmessage ?? '',
            );
            items.push({
              externalId: extId,
              source: effectiveSource,
              title: cleanSubject || `Thông báo Moodle #${n.id}`,
              rawContent: cleanBody || cleanSubject || '',
              publishedAt: new Date(n.timecreated * 1000).toISOString(),
              sourceUrl: n.contexturl ?? baseUrl,
              tags: [sourceTag, 'Thông báo'],
            });
          }
        }
      }
    }

    // 3. Silent persisted browser-session harvest (zero residual windows)
    if (
      (!cfg.token || !anyStrategySucceeded || icsFailed) &&
      cfg.sessionConnected &&
      Boolean(process.versions.electron)
    ) {
      try {
        sessionIncomplete = true;
        await withBackgroundWindow(this.partition, async win => {
          await loadPage(win, baseUrl + '/my/');
          await delay(2500);
          const harvested = await this.harvestFromBrowserWindow(win, baseUrl);
          if (!harvested.loggedIn) return;
          sessionIncomplete = !harvested.calendarRead;
          if (harvested.calendarRead) anyStrategySucceeded = true;
          for (const it of harvested.rawItems) {
            if (!seenIds.has(it.externalId)) items.push(it);
          }
        }, 35000);
      } catch {
        // Preserve items from independent sources.
      }
    }

    if (!anyStrategySucceeded) {
      return {
        items: dedupMoodleRawItems(items),
        skipReconcile: true,
        notes: icsFailed ? 'Không tải được link lịch Moodle. Kiểm tra mạng hoặc lấy lại URL.' : 'Phiên Moodle chưa sẵn sàng hoặc đã hết hạn',
      };
    }

    return {
      items: dedupMoodleRawItems(items),
      ...(sessionIncomplete ? { notes: 'Chưa đọc được lịch từ phiên đăng nhập. Kiểm tra lại Moodle.', skipReconcile: true } : {}),
      ...(icsFailed ? { notes: 'Không đọc được link lịch. Đã dùng kết nối Moodle khác.', skipReconcile: true } : {}),
    };
  }
}
