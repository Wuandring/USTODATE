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
import type { AcademicRepository } from '../storage/AcademicRepository';
import { convertScore10To4, isNonGpaCourse } from './GpaCalculator';
import type { ConnectorSyncOutput, ISourceConnector } from './ISourceConnector';

const nodeRequire = createRequire(import.meta.url);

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
  semester = 'HK1 2026-2027',
): WeeklyClassSession[] {
  const $ = cheerio.load(html);
  const sessions: WeeklyClassSession[] = [];

  $('table tr').each((idx, row) => {
    const cells = $(row)
      .find('td')
      .map((_, td) => $(td).text().replace(/\s+/g, ' ').trim())
      .get();
    if (cells.length < 4) return;

    // Supports common Portal column layouts:
    // [CourseCode, CourseName, Day, Periods, Room, Campus/Location, Lecturer?]
    const courseCode = cells[0];
    const courseName = cells[1];
    if (!courseCode || !courseName || /mã môn|mã hp/i.test(courseCode)) return;

    const dayOfWeek = parseDayOfWeekVi(cells[2]);
    const { start, end } = parsePeriods(cells[3]);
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
    const cells = $(row)
      .find('td')
      .map((_, td) => $(td).text().replace(/\s+/g, ' ').trim())
      .get();
    if (cells.length < 5) return;

    const courseCode = cells[0];
    const courseName = cells[1];
    if (!courseCode || /mã môn|mã hp/i.test(courseCode)) return;

    const dateMatch = cells[2].match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})/);
    if (!dateMatch) return;
    const examDate = `${dateMatch[3]}-${dateMatch[2].padStart(2, '0')}-${dateMatch[1].padStart(2, '0')}`;
    const startTime = (cells[3].match(/\d{1,2}:\d{2}/)?.[0] ?? '07:30').padStart(5, '0');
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
  defaultSemester = 'HK1 2026-2027',
): CourseGradeItem[] {
  const $ = cheerio.load(html);
  const grades: CourseGradeItem[] = [];

  $('table tr').each((idx, row) => {
    const cells = $(row)
      .find('td')
      .map((_, td) => $(td).text().replace(/\s+/g, ' ').trim())
      .get();
    if (cells.length < 4) return;

    // Handles both 4+ col ([Code, Name, Credits, Score10, Semester?]) and 5+ col
    const maybeSem = /^\d{4}|HK/i.test(cells[0]) && cells.length >= 5;
    const semester = maybeSem ? cells[0] : defaultSemester;
    const courseCode = maybeSem ? cells[1] : cells[0];
    const courseName = maybeSem ? cells[2] : cells[1];
    const credits = Number((maybeSem ? cells[3] : cells[2]).replace(',', '.'));
    const score10 = Number((maybeSem ? cells[4] : cells[3]).replace(',', '.'));

    if (
      !courseCode ||
      !courseName ||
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
    const deadlineAt = extractVietnameseDateIso(text);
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
export class HcmusPortalAdapter implements ISourceConnector {
  readonly source = 'HCMUS_PORTAL' as const;
  readonly label = 'Portal HCMUS (TKB • Lịch thi • GPA)';
  private hasSessionFlag = false;

  constructor(private readonly repo: AcademicRepository) {}

  isConfigured(): boolean {
    return this.hasSessionFlag || this.repo.getWeeklyClasses().length > 0;
  }

  markSessionActive(): void {
    this.hasSessionFlag = true;
  }

  async sync(): Promise<ConnectorSyncOutput> {
    // Portal data is primarily updated when user logs in via isolated portal window
    // or passively via the Chrome/Edge Companion Extension.
    return {
      items: [],
      notes: this.isConfigured()
        ? 'Đã sẵn sàng đồng bộ TKB, Lịch thi & GPA'
        : 'Bấm "Đăng nhập Portal" hoặc mở portal.hcmus.edu.vn kèm Extension',
    };
  }

  /**
   * Opens a visible, isolated BrowserWindow for the student to authenticate
   * with HCMUS Portal / SSO (never bypassing CAPTCHA or MFA). Once loaded, the
   * user can browse to TKB / Lịch thi / Điểm and click "Lấy dữ liệu ngay".
   */
  async openInteractivePortalWindow(
    onSynced?: () => void,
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
      let didSync = false;

      const tryExtractFromPage = async () => {
        if (win.isDestroyed()) return;
        try {
          const html = (await win.webContents.executeJavaScript(
            'document.documentElement.outerHTML',
          )) as string;
          const classes = parsePortalTimetableHtml(html);
          const exams = parsePortalExamsHtml(html);
          const grades = parsePortalGradesHtml(html);

          if (classes.length > 0) {
            this.repo.replaceWeeklyClasses(classes, false);
            didSync = true;
          }
          if (exams.length > 0) {
            this.repo.replaceExamSchedules(exams, false);
            didSync = true;
          }
          if (grades.length > 0) {
            this.repo.replaceCourseGrades(grades, false);
            didSync = true;
          }
          if (didSync) {
            this.hasSessionFlag = true;
            onSynced?.();
          }
        } catch {
          // Ignore transient navigation errors while user logs in
        }
      };

      win.webContents.on('did-finish-load', () => {
        void tryExtractFromPage();
      });

      win.on('closed', () => {
        resolve({
          synced: didSync,
          message: didSync
            ? 'Đã đồng bộ dữ liệu từ Portal HCMUS.'
            : 'Đã đóng cửa sổ Portal HCMUS.',
        });
      });
    });
  }
}
