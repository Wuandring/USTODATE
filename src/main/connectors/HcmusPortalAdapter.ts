import { delay, loadPage, readDom, withBackgroundWindow } from './BackgroundWindow';
import * as cheerio from 'cheerio';
import { createRequire } from 'node:module';
import { HCMUS_PERIOD_SCHEDULE } from '../../shared/hcmus-constants';
import type {
  CourseGradeItem,
  ExamScheduleItem,
  RawAcademicItem,
  WeeklyClassSession,
} from '../../shared/types';
import { detectHcmusCampus, extractVietnameseDateIso } from '../pipeline/CampusExtractor';
import type { IngestionPipeline } from '../pipeline/IngestionPipeline';
import type { AcademicRepository } from '../storage/AcademicRepository';
import { convertScore10To4, isNonGpaCourse } from './GpaCalculator';
import type { ConnectorSyncOutput, ISourceConnector } from './ISourceConnector';

const nodeRequire = createRequire(import.meta.url);

/**
 * Strips an optional leading STT row-index column ("1", "2", "12") when the
 * next cell looks like an HCMUS course code (e.g. CSC10007, MTH00030).
 */
function normalizePortalRowCells(rawCells: string[]): string[] {
  if (rawCells.length >= 5 && /^\d{1,3}$/.test(rawCells[0])) {
    if (/^[A-Z]{2,4}\d{4,6}[A-Z]?$/i.test(rawCells[1])) {
      return rawCells.slice(1);
    }
    if (
      rawCells.length >= 6 &&
      /^(?:\d{4}|HK)/i.test(rawCells[1]) &&
      /^[A-Z]{2,4}\d{4,6}[A-Z]?$/i.test(rawCells[2])
    ) {
      return rawCells.slice(1);
    }
  }
  return rawCells;
}

// Prefer column names when Portal adds or moves a column. Unlabelled tables
// still use the legacy positional layout (including an optional STT index).
function portalCells($: cheerio.CheerioAPI, row: import('domhandler').Element,
  section: 'classes' | 'exams' | 'grades'): string[] {
  const raw = $(row).children('td').map((_, td) => $(td).text().replace(/\s+/g, ' ').trim()).get();
  if (!raw.length) return [];
  const labels = $(row).closest('table').find('tr').first().children('th,td')
    .map((_, cell) => $(cell).text().replace(/\s+/g, ' ').trim().toLowerCase()).get();
  const index = (p: RegExp) => labels.findIndex(name => p.test(name));
  const value = (p: RegExp) => raw[index(p)] ?? '';
  const code = /^mã (?:học phần|hp|môn|mh)|^course code/;
  const title = /^(?:tên )?(?:học phần|hp|môn|mh)|^course name/;
  if (index(code) < 0 || index(title) < 0) return normalizePortalRowCells(raw);
  const base = [value(code), value(title)];
  const room = value(/^(?:phòng|p\.|room)/);
  const campus = value(/cơ sở|địa điểm|campus/) || room;
  if (section === 'classes') {
    const first = value(/tiết bắt đầu|từ tiết/);
    const last = value(/tiết kết thúc|đến tiết/);
    const periods = first && last ? first + '-' + last : value(/^tiết|^period/);
    return [...base, value(/^thứ|ngày học|^day/), periods, room, campus, value(/giảng viên|^gv/)];
  }
  if (section === 'exams') {
    return [...base, value(/ngày thi|^ngày$|exam date/), value(/giờ|bắt đầu|^time/),
      room, campus, value(/loại thi|hình thức|ghi chú/)];
  }
  const semester = value(/học kỳ|học kì|^hk$|semester/);
  const score = value(/điểm.*10|điểm tổng kết|điểm học phần|^điểm$|^điểm tk$|^score/);
  return [...(semester ? [semester] : []), ...base, value(/tín chỉ|^stc$|^tc$|credits/), score];
}

function parseDayOfWeekVi(raw: string): WeeklyClassSession['dayOfWeek'] {
  const s = raw.toLowerCase();
  if (s.includes('chủ nhật') || s.includes('cn') || s.includes('8')) return 7;
  const m = s.match(/([2-7])/);
  if (m) return (Number(m[1]) - 1) as WeeklyClassSession['dayOfWeek'];
  return 2;
}

function parsePeriods(raw: string): { start: number; end: number } {
  const m = raw.match(/(\d{1,2})\s*[-–>]\s*(\d{1,2})/);
  if (m) return { start: Number(m[1]), end: Number(m[2]) };
  const single = raw.match(/(\d{1,2})/);
  if (single) {
    const p = Number(single[1]);
    return { start: p, end: p + 2 };
  }
  return { start: 1, end: 3 };
}

export function parsePortalTimetableHtml(
  html: string,
  semester = 'Chưa rõ học kỳ',
): WeeklyClassSession[] {
  const $ = cheerio.load(html);
  const sessions: WeeklyClassSession[] = [];

  $('table tr').each((idx, row) => {
    const cells = portalCells($, row, 'classes');
    if (cells.length < 4) return;

    // Supports common Portal column layouts:
    // [CourseCode, CourseName, Day, Periods, Room, Campus/Location, Lecturer?]
    const courseCode = cells[0];
    const courseName = cells[1];
    if (!courseCode || !courseName || /mã môn|mã hp/i.test(courseCode)) return;

    if (!/^(?:thứ\s*|t)?[2-8]$|^(?:cn|chủ nhật)$/i.test(cells[2]) ||
        !/^(?:tiết\s*)?\d{1,2}(?:\s*[-–>]\s*\d{1,2})?$/i.test(cells[3])) return;
    if (!/^[A-Z]{2,8}[A-Z0-9_-]*\d[A-Z0-9_-]*$/i.test(courseCode)) return;
    const dayOfWeek = parseDayOfWeekVi(cells[2]);
    const { start, end } = parsePeriods(cells[3]);
    if (!HCMUS_PERIOD_SCHEDULE[start] || !HCMUS_PERIOD_SCHEDULE[end] || start > end) return;
    const room = cells[4] ?? 'P. Học';
    const locationHint = cells[5] ?? room;
    const lecturer = cells[6];

    const startTime = HCMUS_PERIOD_SCHEDULE[start]?.start ?? '07:30';
    const endTime = HCMUS_PERIOD_SCHEDULE[end]?.end ?? '11:00';
    const { campus } = detectHcmusCampus(`${room} ${locationHint}`, locationHint);

    sessions.push({
      id: `portal-cls-${courseCode}-${dayOfWeek}-${start}-${idx}`,
      courseCode,
      courseName,
      dayOfWeek,
      startPeriod: start,
      endPeriod: end,
      startTime,
      endTime,
      room,
      campus,
      lecturer: lecturer || undefined,
      semester,
    });
  });

  return sessions;
}

export function parsePortalExamsHtml(html: string): ExamScheduleItem[] {
  const $ = cheerio.load(html);
  const exams: ExamScheduleItem[] = [];

  $('table tr').each((idx, row) => {
    const cells = portalCells($, row, 'exams');
    if (cells.length < 5) return;

    const courseCode = cells[0];
    const courseName = cells[1];
    if (!courseCode || /mã môn|mã hp/i.test(courseCode)) return;

    const dateMatch = cells[2].match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})/);
    if (!dateMatch) return;
    const examDate = `${dateMatch[3]}-${dateMatch[2].padStart(2, '0')}-${dateMatch[1].padStart(2, '0')}`;
    const clock = cells[3].match(/\b([01]?\d|2[0-3])[:hg]([0-5]\d)\b/i);
    if (!clock) return;
    const startTime = clock[1].padStart(2, '0') + ':' + clock[2];
    const room = cells[4] ?? 'Phòng thi';
    const locationHint = cells[5] ?? room;
    const { campus } = detectHcmusCampus(`${room} ${locationHint}`, locationHint);
    const examType = /giữa kỳ|gk/i.test(cells.join(' ')) ? 'GIUA_KY' : 'CUOI_KY';

    exams.push({
      id: `portal-ex-${courseCode}-${examDate}-${idx}`,
      courseCode,
      courseName,
      examDate,
      startTime,
      room,
      campus,
      examType,
      notes: cells[6] || undefined,
    });
  });

  return exams;
}

export function parsePortalGradesHtml(
  html: string,
  defaultSemester = 'Chưa rõ học kỳ',
): CourseGradeItem[] {
  const $ = cheerio.load(html);
  const grades: CourseGradeItem[] = [];

  $('table tr').each((idx, row) => {
    const cells = portalCells($, row, 'grades');
    if (cells.length < 4) return;

    // Handles both 4+ col ([Code, Name, Credits, Score10, Semester?]) and 5+ col
    const maybeSem = cells.length >= 5 && /^(?:\d{4}|HK|học k[ỳì]|[123]$)/i.test(cells[0]);
    const semester = maybeSem ? cells[0] : defaultSemester;
    const courseCode = maybeSem ? cells[1] : cells[0];
    const courseName = maybeSem ? cells[2] : cells[1];
    const credits = Number((maybeSem ? cells[3] : cells[2]).replace(',', '.'));
    const score10 = Number((maybeSem ? cells[4] : cells[3]).replace(',', '.'));

    if (
      !courseCode || !/^[A-Z]{2,8}[A-Z0-9_-]*\d[A-Z0-9_-]*$/i.test(courseCode) ||
      !courseName ||
      !(maybeSem ? cells[4] : cells[3]) ||
      score10 < 0 || score10 > 10 ||
      (!maybeSem && cells.length >= 5 && /^(?:[A-Z]\d{1,4}|P\.|phòng)/i.test(cells[4])) ||
      Number.isNaN(credits) ||
      Number.isNaN(score10) ||
      credits <= 0
    ) {
      return;
    }

    const { score4, letter } = convertScore10To4(score10);
    const nonGpa = isNonGpaCourse(courseCode, courseName);

    grades.push({
      id: `portal-gr-${semester}-${courseCode}-${idx}`,
      semester,
      courseCode,
      courseName,
      credits,
      score10,
      score4,
      letterGrade: letter,
      excludedFromGpa: nonGpa.excluded,
      excludeReason: nonGpa.reason,
    });
  });

  return grades;
}

export function parsePortalTuitionHtml(html: string): RawAcademicItem[] {
  const $ = cheerio.load(html);
  const items: RawAcademicItem[] = [];

  $('table tr').each((idx, row) => {
    const text = $(row).text().replace(/\s+/g, ' ').trim();
    if (!text) return;
    if (!/(học phí|hoc phi|đkhp|đăng ký học phần)/i.test(text)) return;
    const deadlineAt = extractVietnameseDateIso(text, new Date(), {
      defaultHour: 23,
      defaultMinute: 59,
      preferEndOfRange: true,
    });
    if (!deadlineAt) return;
    items.push({
      externalId: `portal-tuition-${idx}-${deadlineAt.slice(0, 10)}`,
      source: 'HCMUS_PORTAL',
      title: text.slice(0, 90),
      rawContent: text,
      publishedAt: new Date().toISOString(),
      deadlineAt,
      preDetectedCategory: 'HOC_PHI',
      tags: ['Portal', 'Học phí & ĐKHP'],
    });
  });

  return items;
}

/**
 * Adapter for HCMUS Portal (student.hcmus.edu.vn / portal.hcmus.edu.vn).
 * Supports interactive isolated sign-in via Electron partition 'persist:hcmus-portal'
 * and passive snapshots pushed by the Companion Browser Extension.
 */
const portalHosts = new Set(['student.hcmus.edu.vn', 'portal.hcmus.edu.vn']);
export function isPortalUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && portalHosts.has(url.hostname) && !url.port;
  } catch { return false; }
}

// Runs in the isolated Portal page. Only read navigation links, never submit forms.
export function readPortalPage() {
  const links = new Map<string, string>();
  const labels = [
    ['thời khóa biểu', /^(?:xem |tra cứu )?(?:thời kh(?:óa|oá|oa) biểu|lịch học|tkb|timetable|class schedule)(?=\s|$)/i],
    ['lịch thi', /^(?:xem |tra cứu )?(?:lịch thi|exam schedule)(?=\s|$)/i],
    ['bảng điểm', /^(?:xem |tra cứu )?(?:bảng điểm|điểm|kết quả học tập|transcript|grades)/i],
    ['học phí', /^(?:xem |tra cứu |thông tin )?(?:học phí|công nợ|tuition)/i],
  ] as const;
  for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const label = (a.textContent || a.title || '').trim().replace(/\s+/g, ' ');
    const section = labels.find(([, pattern]) => pattern.test(label))?.[0];
    if (!section || links.has(section) || a.origin !== location.origin ||
        a.href === location.href || a.getAttribute('href') === '#' ||
        /logout|delete|payment|thanh toán|đăng ký|hủy/i.test(label + ' ' + a.href)) continue;
    links.set(section, a.href);
  }
  return {
    login: !!document.querySelector('input[type=password]') || /^\/login\b/.test(location.pathname),
    links: Array.from(links, ([section, href]) => ({ section, href })),
    html: Array.from(document.querySelectorAll('table')).filter(t => !t.closest('table table'))
      .map(t => t.outerHTML).join('\n'),
  };
}

export function parsePortalSnapshot(html: string, semester?: string) {
  function unique<T>(rows: T[], key: (row: T) => string) {
    return Array.from(new Map(rows.map(row => [key(row), row])).values());
  }
  return {
    classes: unique(parsePortalTimetableHtml(html, semester), c => [c.courseCode,c.dayOfWeek,c.startPeriod,c.room].join('|')),
    exams: unique(parsePortalExamsHtml(html), e => [e.courseCode,e.examDate,e.startTime].join('|')),
    grades: unique(parsePortalGradesHtml(html, semester), g => g.semester + '|' + g.courseCode),
    tuition: unique(parsePortalTuitionHtml(html), t => t.rawContent),
  };
}

// A portal page may contain just one semester or one page of results.
export function storePortalSnapshot(repo: AcademicRepository, snapshot: ReturnType<typeof parsePortalSnapshot>) {
  const changes: string[] = [];
  const retained: string[] = [];
  function merge<T extends { id: string; courseCode: string }>(
    label: string, existing: T[], incoming: T[], key: (row: T) => string,
    signature: (row: T) => string, save: (rows: T[]) => void,
  ) {
    if (!incoming.length) return;
    const old = existing.filter(row => row.id.startsWith('portal-'));
    const previous = new Map(old.map(row => [key(row), signature(row)]));
    const keys = new Set(incoming.map(key));
    const extras = old.filter(row => !keys.has(key(row)));
    if (extras.length) retained.push(label);
    const changed = incoming.filter(row => previous.get(key(row)) !== signature(row));
    if (!changed.length && old.length) return;
    // Stable per-snapshot row numbers prevent clashes with retained pages.
    save([...incoming, ...extras].map((row, i) => ({
      ...row, id: row.id.replace(/-\d+$/, '-' + i),
    })));
    changes.push(label + ' · ' + [...new Set(changed.map(row => row.courseCode))].slice(0, 4).join(', '));
  }
  merge('Lịch học', repo.getWeeklyClasses(), snapshot.classes,
    c => [c.courseCode,c.dayOfWeek,c.startPeriod].join('|'),
    c => [c.endPeriod,c.room,c.campus,c.lecturer,c.semester].join('|'), rows => repo.replaceWeeklyClasses(rows));
  merge('Lịch thi', repo.getExamSchedules(), snapshot.exams,
    e => [e.courseCode,e.examType].join('|'),
    e => [e.examDate,e.startTime,e.room,e.campus].join('|'), rows => repo.replaceExamSchedules(rows));
  merge('Điểm', repo.getTranscriptOverview().courses, snapshot.grades,
    g => g.semester + '|' + g.courseCode, g => g.score10 + '|' + g.credits, rows => repo.replaceCourseGrades(rows));
  return { changes, retained };
}

export class HcmusPortalAdapter implements ISourceConnector {
  readonly source = 'HCMUS_PORTAL' as const;
  readonly label = 'Portal HCMUS (TKB • Lịch thi • GPA)';
  private hasSessionFlag = false;

  constructor(
    private readonly repo: AcademicRepository,
    private readonly getPersistedSession: () => boolean = () => false,
  ) {}

  isConfigured(): boolean {
    return this.hasSessionFlag || this.getPersistedSession();
  }

  clearSession(): void { this.hasSessionFlag = false; }

  markSessionActive(): void {
    this.hasSessionFlag = true;
  }

  async sync(): Promise<ConnectorSyncOutput> {
    if (!this.isConfigured()) return { items: [], notes: 'Chưa đăng nhập Portal.' };
    const pages = new Map<string, string>();
    const missing = new Set<string>();
    try {
      await withBackgroundWindow('persist:hcmus-portal', async win => {
        const open = async (url: string, root = false) => {
          await loadPage(win, url);
          for (let n = 0; n < 16; n++) {
            await delay(500);
            if (!isPortalUrl(win.webContents.getURL())) continue;
            const page = await readDom(win, readPortalPage);
            if (page.login) break;
            if ((root && page.links.length) || (!root && page.html.includes('<td'))) return page;
            if (n === 15 && page.html) return page;
          }
          throw new Error('Không tìm thấy dữ liệu Portal');
        };
        const home = await open('https://student.hcmus.edu.vn/', true);
        pages.set('Trang chính', home.html);
        for (const link of home.links) {
          if (!this.isConfigured() || win.isDestroyed()) break;
          try {
            const page = await open(link.href);
            pages.set(link.section, page.html);
          } catch {
            missing.add(link.section);
          }
        }
      }, 72000);
    } catch {
      missing.add('trang chính');
    }
    if (!this.isConfigured()) return { items: [] };
    const home = parsePortalSnapshot(pages.get('Trang chính') ?? '');
    const snapshot = {
      classes: pages.has('thời khóa biểu') ? parsePortalTimetableHtml(pages.get('thời khóa biểu')!) : home.classes,
      exams: pages.has('lịch thi') ? parsePortalExamsHtml(pages.get('lịch thi')!) : home.exams,
      grades: pages.has('bảng điểm') ? parsePortalGradesHtml(pages.get('bảng điểm')!) : home.grades,
      tuition: parsePortalTuitionHtml(pages.get('học phí') || pages.get('Trang chính') || ''),
    };
    const { changes, retained } = storePortalSnapshot(this.repo, snapshot);
    if (!snapshot.classes.length) missing.add('thời khóa biểu');
    if (!snapshot.exams.length) missing.add('lịch thi');
    if (!snapshot.grades.length) missing.add('bảng điểm');
    if (!snapshot.tuition.length && !pages.has('học phí')) missing.add('hạn học phí');
    const warnings = [
      missing.size && 'Chưa thấy dữ liệu cho ' + [...missing].join(', ') + '. Có thể trường chưa công bố hoặc trang đã đổi.',
      retained.length && 'Đang giữ một số mục cũ chưa xác minh trong ' + retained.join(', ') + '.',
    ].filter(Boolean);
    return {
      items: snapshot.tuition,
      academicChanges: changes,
      importedRows: snapshot.classes.length + snapshot.exams.length + snapshot.grades.length,
      notes: !pages.size ? 'Không mở được Portal. Kiểm tra mạng và đăng nhập lại.'
        : warnings.join(' ') || undefined,
    };
  }

  /**
   * Opens a visible, isolated BrowserWindow for the student to authenticate
   * with HCMUS Portal / SSO (never bypassing CAPTCHA or MFA). Polls every 3s
   * so ASP.NET UpdatePanel / SPA tab transitions for TKB, Lịch thi, Điểm & Học phí
   * are captured automatically without requiring a full page reload.
   */
  async openInteractivePortalWindow(
    onSynced?: () => void,
    pipeline?: IngestionPipeline,
  ): Promise<{ synced: boolean; message: string }> {
    const electron = nodeRequire('electron') as typeof import('electron');
    const win = new electron.BrowserWindow({
      width: 1120,
      height: 760,
      title: 'Đăng nhập Portal HCMUS — USTODATE',
      webPreferences: {
        partition: 'persist:hcmus-portal',
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    await win.loadURL('https://student.hcmus.edu.vn/');

    return new Promise((resolve) => {
      let previousHtml = '';
      let didSync = false;
      let syncedClassCount = 0;
      let syncedExamCount = 0;
      let syncedGradeCount = 0;
      let syncedTuitionCount = 0;

      const tryExtractFromPage = async () => {
        if (win.isDestroyed()) return;
        try {
          if (!isPortalUrl(win.webContents.getURL())) return;
          const page = await readDom(win, readPortalPage);
          if (page.login) return;
          if (page.links.length && !didSync) {
            this.hasSessionFlag = true;
            didSync = true;
            onSynced?.();
            win.setTitle('Đã nhận Portal · Đóng cửa sổ để tự động đồng bộ');
          }
          const html = page.html;
          if (!html || html === previousHtml) return;
          previousHtml = html;
          const snapshot = parsePortalSnapshot(html);
          storePortalSnapshot(this.repo, snapshot);
          const { classes, exams, grades, tuition } = snapshot;
          if (classes.length) syncedClassCount = classes.length;
          if (exams.length) syncedExamCount = exams.length;
          if (grades.length) syncedGradeCount = grades.length;
          if (classes.length || exams.length || grades.length) didSync = true;
          if (tuition.length > 0 && pipeline) {
            for (const item of tuition) {
              const ctx = await pipeline.ingest(item);
              if (!ctx.shouldStop) syncedTuitionCount++;
            }
            didSync = true;
          }
          if (didSync) {
            this.hasSessionFlag = true;
            onSynced?.();
            if (!win.isDestroyed()) {
              win.setTitle(
                `✓ Portal đã lấy: ${syncedClassCount} tiết TKB · ${syncedExamCount} lịch thi · ${syncedGradeCount} môn điểm`,
              );
            }
          }
        } catch {
          // Ignore transient navigation errors while user logs in
        }
      };

      win.webContents.on('did-finish-load', () => {
        void tryExtractFromPage();
      });
      void tryExtractFromPage();
      const timer = setInterval(() => {
        void tryExtractFromPage();
      }, 3000);

      win.on('closed', () => {
        clearInterval(timer);
        resolve({
          synced: didSync,
          message: didSync
            ? syncedClassCount + syncedExamCount + syncedGradeCount === 0 ? 'Đã liên kết Portal. Đang kiểm tra các mục học vụ.' : `Đã đồng bộ Portal (${syncedClassCount} lịch học, ${syncedExamCount} lịch thi, ${syncedGradeCount} môn điểm${syncedTuitionCount > 0 ? `, ${syncedTuitionCount} hạn học phí` : ''}).`
            : 'Chưa thấy menu học vụ. Hãy đăng nhập lại và đợi Portal tải xong.',
        });
      });
    });
  }
}
