import { randomUUID } from 'node:crypto';
import {
  DEFAULT_OFFICIAL_SENDERS,
  DEFAULT_PINNED_FB_GROUPS,
  DEFAULT_TRUSTED_FB_AUTHORS,
  EXTENSION_BRIDGE_PORT,
  HCMUS_PERIOD_SCHEDULE,
} from '../../shared/hcmus-constants';
import {
  todayVietnamDateKey,
  toVietnamDateKey,
} from '../../shared/date-utils';
import type {
  AppSettings,
  CalendarClassInstance,
  CalendarDayCell,
  CalendarItemEntry,
  CampusCode,
  ConnectorStatus,
  CourseGradeItem,
  ExamScheduleItem,
  ItemCategory,
  ScheduleOverrideItem,
  SearchFilterOptions,
  SearchHit,
  SourceType,
  StickerType,
  TranscriptOverview,
  UnifiedAcademicItem,
  WeeklyClassSession,
} from '../../shared/types';
import { calculateTranscriptOverview } from '../connectors/GpaCalculator';
import { cleanMoodleTitle } from '../connectors/moodleEventUtils';
import type { DatabaseManager } from './DatabaseManager';
import { DEFAULT_FILTER_RULE } from './FilterSpecification';
import {
  buildExpandedIndexText,
  buildFtsMatchQuery,
} from './VietnameseSearchNormalizer';

const toLocalDateKey = toVietnamDateKey;
export const getTodayLocalKey = todayVietnamDateKey;

function mapCategoryToSticker(category: ItemCategory): StickerType {
  switch (category) {
    case 'DRL':
      return 'DRL';
    case 'CHUYEN_DE':
      return 'SEMINAR';
    case 'DEADLINE':
      return 'DEADLINE';
    case 'LICH_THI':
      return 'EXAM';
    case 'LICH_HOC':
      return 'CLASS';
    case 'GIANG_VIEN':
      return 'LECTURER';
    case 'HOC_PHI':
      return 'TUITION';
    default:
      return 'DEADLINE';
  }
}

export function detectSameDayCampusConflict(campuses: CampusCode[]): {
  hasConflict: boolean;
  detail?: string;
} {
  const hasCs1 = campuses.includes('CS1');
  const hasCs2 = campuses.includes('CS2');
  if (hasCs1 && hasCs2) {
    return {
      hasConflict: true,
      detail:
        'Có hoạt động ở cả CS1 (Nguyễn Văn Cừ) và CS2 (Linh Trung) trong cùng ngày — nhớ canh thời gian di chuyển!',
    };
  }
  return { hasConflict: false };
}

/**
 * Design Pattern #4a: Repository Pattern
 * Single source of truth for academic items, FTS5 Vietnamese Smart Search,
 * monthly Locket calendar assembly, GPA/Schedule/Exam sheets, and Settings.
 */
export class AcademicRepository {
  constructor(private readonly dbManager: DatabaseManager) {}

  private rowToItem(row: Record<string, unknown>): UnifiedAcademicItem {
    return {
      id: String(row.id),
      externalId: String(row.external_id),
      source: row.source as UnifiedAcademicItem['source'],
      category: row.category as UnifiedAcademicItem['category'],
      title: String(row.title),
      rawContent: String(row.raw_content),
      summary: String(row.summary),
      courseCode: row.course_code ? String(row.course_code) : undefined,
      lecturerName: row.lecturer_name ? String(row.lecturer_name) : undefined,
      senderEmail: row.sender_email ? String(row.sender_email) : undefined,
      publishedAt: String(row.published_at),
      eventStartAt: row.event_start_at ? String(row.event_start_at) : undefined,
      eventEndAt: row.event_end_at ? String(row.event_end_at) : undefined,
      deadlineAt: row.deadline_at ? String(row.deadline_at) : undefined,
      campus: row.campus as CampusCode,
      locationText: row.location_text ? String(row.location_text) : undefined,
      registrationUrl: row.registration_url
        ? String(row.registration_url)
        : undefined,
      sourceUrl: row.source_url ? String(row.source_url) : undefined,
      attachmentNames: JSON.parse(String(row.attachment_names || '[]')),
      tags: JSON.parse(String(row.tags || '[]')),
      priorityScore: Number(row.priority_score ?? 50),
      isRead: Boolean(row.is_read),
      isPinned: Boolean(row.is_pinned),
      isImportant: Boolean(row.is_important),
      summarizedBy:
        (row.summarized_by as UnifiedAcademicItem['summarizedBy']) ??
        'LOCAL_HEURISTIC',
      contentHash: String(row.content_hash),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  getItemBySourceExternalId(
    source: string,
    externalId: string,
  ): UnifiedAcademicItem | undefined {
    const row = this.dbManager.db
      .prepare('SELECT * FROM academic_items WHERE source = ? AND external_id = ?')
      .get(source, externalId);
    return row ? this.rowToItem(row) : undefined;
  }

  getItemById(id: string): UnifiedAcademicItem | undefined {
    const row = this.dbManager.db
      .prepare('SELECT * FROM academic_items WHERE id = ?')
      .get(id);
    return row ? this.rowToItem(row) : undefined;
  }

  upsertItem(
    item: Omit<UnifiedAcademicItem, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      isDemo?: boolean;
    },
  ): UnifiedAcademicItem {
    const now = new Date().toISOString();
    let existing = this.getItemBySourceExternalId(item.source, item.externalId);
    let resolvedExternalId = item.externalId;

    // Fallback deduplication for Moodle items that came from different endpoints (.ics / REST / extension)
    if (
      !existing &&
      (item.source === 'HCMUS_MOODLE' || item.source === 'FIT_MOODLE')
    ) {
      const targetClean = cleanMoodleTitle(item.title).toLowerCase();
      const targetCourse = (item.courseCode ?? '').trim().toUpperCase();
      const candidates = this.dbManager.db
        .prepare('SELECT * FROM academic_items WHERE source = ?')
        .all(item.source)
        .map((r) => this.rowToItem(r));
      const matched = candidates.find(
        (c) =>
          (c.courseCode ?? '').trim().toUpperCase() === targetCourse &&
          cleanMoodleTitle(c.title).toLowerCase() === targetClean,
      );
      if (matched) {
        existing = matched;
        resolvedExternalId = matched.externalId;
      }
    }

    const id = existing?.id ?? item.id ?? randomUUID();
    const createdAt = existing?.createdAt ?? now;

    this.dbManager.db
      .prepare(
        `INSERT INTO academic_items (
          id, external_id, source, category, title, raw_content, summary,
          course_code, lecturer_name, sender_email, published_at, event_start_at,
          event_end_at, deadline_at, campus, location_text, registration_url,
          source_url, attachment_names, tags, priority_score, is_read, is_pinned,
          is_important, summarized_by, content_hash, is_demo, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?
        )
        ON CONFLICT(source, external_id) DO UPDATE SET
          category = excluded.category,
          title = excluded.title,
          raw_content = excluded.raw_content,
          summary = excluded.summary,
          course_code = excluded.course_code,
          lecturer_name = excluded.lecturer_name,
          sender_email = excluded.sender_email,
          published_at = excluded.published_at,
          event_start_at = excluded.event_start_at,
          event_end_at = excluded.event_end_at,
          deadline_at = excluded.deadline_at,
          campus = excluded.campus,
          location_text = excluded.location_text,
          registration_url = excluded.registration_url,
          source_url = excluded.source_url,
          attachment_names = excluded.attachment_names,
          tags = excluded.tags,
          priority_score = excluded.priority_score,
          is_important = excluded.is_important,
          summarized_by = excluded.summarized_by,
          content_hash = excluded.content_hash,
          is_demo = excluded.is_demo,
          updated_at = excluded.updated_at`,
      )
      .run(
        id,
        resolvedExternalId,
        item.source,
        item.category,
        item.title,
        item.rawContent,
        item.summary,
        item.courseCode ?? null,
        item.lecturerName ?? null,
        item.senderEmail ?? null,
        item.publishedAt,
        item.eventStartAt ?? null,
        item.eventEndAt ?? null,
        item.deadlineAt ?? null,
        item.campus,
        item.locationText ?? null,
        item.registrationUrl ?? null,
        item.sourceUrl ?? null,
        JSON.stringify(item.attachmentNames),
        JSON.stringify(item.tags),
        item.priorityScore,
        existing ? (existing.isRead ? 1 : 0) : item.isRead ? 1 : 0,
        existing ? (existing.isPinned ? 1 : 0) : item.isPinned ? 1 : 0,
        item.isImportant ? 1 : 0,
        item.summarizedBy,
        item.contentHash,
        item.isDemo ? 1 : 0,
        createdAt,
        now,
      );

    // Refresh FTS5 entry
    const indexText = buildExpandedIndexText([
      item.title,
      item.summary,
      item.rawContent,
      item.courseCode,
      item.lecturerName,
      item.senderEmail,
      item.locationText,
      item.campus,
      item.category,
      ...item.tags,
      ...item.attachmentNames,
    ]);

    this.dbManager.db
      .prepare('DELETE FROM academic_items_fts WHERE item_id = ?')
      .run(id);
    this.dbManager.db
      .prepare('INSERT INTO academic_items_fts (item_id, search_text) VALUES (?, ?)')
      .run(id, indexText);

    return this.getItemById(id)!;
  }

  getFeedItems(options?: {
    categories?: ItemCategory[];
    campuses?: CampusCode[];
    onlyImportant?: boolean;
    limit?: number;
  }): UnifiedAcademicItem[] {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (options?.categories && options.categories.length > 0) {
      conditions.push(
        `category IN (${options.categories.map(() => '?').join(', ')})`,
      );
      params.push(...options.categories);
    }
    if (options?.campuses && options.campuses.length > 0) {
      conditions.push(
        `campus IN (${options.campuses.map(() => '?').join(', ')})`,
      );
      params.push(...options.campuses);
    }
    if (options?.onlyImportant) {
      conditions.push('is_important = 1');
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = options?.limit ?? 100;
    params.push(limit);

    const rows = this.dbManager.db
      .prepare(
        `SELECT * FROM academic_items ${where}
         ORDER BY is_pinned DESC, priority_score DESC, published_at DESC
         LIMIT ?`,
      )
      .all(...params);

    return rows.map((r) => this.rowToItem(r));
  }

  searchItems(options: SearchFilterOptions): SearchHit[] {
    const { ftsQuery, normalizedTokens } = buildFtsMatchQuery(options.query);
    const limit = options.limit ?? 30;

    if (!ftsQuery) {
      const feed = this.getFeedItems({
        categories: options.categories,
        campuses: options.campuses,
        onlyImportant: options.onlyImportant,
        limit,
      });
      return feed
        .filter((i) =>
          options.sources && options.sources.length > 0
            ? options.sources.includes(i.source)
            : true,
        )
        .map((item, idx) => ({ item, rank: idx, matchedTerms: [] }));
    }

    const conditions: string[] = ['academic_items_fts MATCH ?'];
    const params: unknown[] = [ftsQuery];

    if (options.categories && options.categories.length > 0) {
      conditions.push(
        `a.category IN (${options.categories.map(() => '?').join(', ')})`,
      );
      params.push(...options.categories);
    }
    if (options.campuses && options.campuses.length > 0) {
      conditions.push(
        `a.campus IN (${options.campuses.map(() => '?').join(', ')})`,
      );
      params.push(...options.campuses);
    }
    if (options.sources && options.sources.length > 0) {
      conditions.push(
        `a.source IN (${options.sources.map(() => '?').join(', ')})`,
      );
      params.push(...options.sources);
    }
    if (options.onlyImportant) {
      conditions.push('a.is_important = 1');
    }

    params.push(limit);

    const rows = this.dbManager.db
      .prepare(
        `SELECT a.*, bm25(academic_items_fts) AS rank_score
         FROM academic_items_fts
         JOIN academic_items a ON a.id = academic_items_fts.item_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY rank_score ASC, a.priority_score DESC, a.published_at DESC
         LIMIT ?`,
      )
      .all(...params);

    return rows.map((r) => ({
      item: this.rowToItem(r),
      rank: Number(r.rank_score ?? 0),
      matchedTerms: normalizedTokens,
    }));
  }

  markItemRead(id: string, isRead: boolean): void {
    this.dbManager.db
      .prepare('UPDATE academic_items SET is_read = ? WHERE id = ?')
      .run(isRead ? 1 : 0, id);
  }

  toggleItemPin(id: string): UnifiedAcademicItem | undefined {
    const current = this.getItemById(id);
    if (!current) return undefined;
    this.dbManager.db
      .prepare('UPDATE academic_items SET is_pinned = ? WHERE id = ?')
      .run(current.isPinned ? 0 : 1, id);
    return this.getItemById(id);
  }

  // Weekly Classes
  replaceWeeklyClasses(
    classes: Array<WeeklyClassSession & { isDemo?: boolean }>,
    isDemoOnly = false,
  ): void {
    if (isDemoOnly) {
      this.dbManager.db.prepare('DELETE FROM weekly_classes WHERE is_demo = 1').run();
    } else {
      this.dbManager.db.prepare('DELETE FROM weekly_classes').run();
    }
    const stmt = this.dbManager.db.prepare(
      `INSERT OR REPLACE INTO weekly_classes (
        id, course_code, course_name, day_of_week, start_period, end_period,
        start_time, end_time, room, campus, lecturer, semester, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const c of classes) {
      stmt.run(
        c.id,
        c.courseCode,
        c.courseName,
        c.dayOfWeek,
        c.startPeriod,
        c.endPeriod,
        c.startTime,
        c.endTime,
        c.room,
        c.campus,
        c.lecturer ?? null,
        c.semester,
        c.isDemo ? 1 : 0,
      );
    }
  }

  getWeeklyClasses(): WeeklyClassSession[] {
    const rows = this.dbManager.db
      .prepare('SELECT * FROM weekly_classes ORDER BY day_of_week ASC, start_period ASC')
      .all();
    return rows.map((r) => ({
      id: String(r.id),
      courseCode: String(r.course_code),
      courseName: String(r.course_name),
      dayOfWeek: Number(r.day_of_week) as WeeklyClassSession['dayOfWeek'],
      startPeriod: Number(r.start_period),
      endPeriod: Number(r.end_period),
      startTime: String(r.start_time),
      endTime: String(r.end_time),
      room: String(r.room),
      campus: r.campus as CampusCode,
      lecturer: r.lecturer ? String(r.lecturer) : undefined,
      semester: String(r.semester),
    }));
  }

  // Exam Schedules
  replaceExamSchedules(
    exams: Array<ExamScheduleItem & { isDemo?: boolean }>,
    isDemoOnly = false,
  ): void {
    if (isDemoOnly) {
      this.dbManager.db.prepare('DELETE FROM exam_schedules WHERE is_demo = 1').run();
    } else {
      this.dbManager.db.prepare('DELETE FROM exam_schedules').run();
    }
    const stmt = this.dbManager.db.prepare(
      `INSERT OR REPLACE INTO exam_schedules (
        id, course_code, course_name, exam_date, start_time,
        duration_minutes, room, campus, exam_type, notes, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const ex of exams) {
      stmt.run(
        ex.id,
        ex.courseCode,
        ex.courseName,
        ex.examDate,
        ex.startTime,
        ex.durationMinutes ?? null,
        ex.room,
        ex.campus,
        ex.examType,
        ex.notes ?? null,
        ex.isDemo ? 1 : 0,
      );
    }
  }

  getExamSchedules(): ExamScheduleItem[] {
    const rows = this.dbManager.db
      .prepare('SELECT * FROM exam_schedules ORDER BY exam_date ASC, start_time ASC')
      .all();
    return rows.map((r) => ({
      id: String(r.id),
      courseCode: String(r.course_code),
      courseName: String(r.course_name),
      examDate: String(r.exam_date),
      startTime: String(r.start_time),
      durationMinutes:
        r.duration_minutes !== null && r.duration_minutes !== undefined
          ? Number(r.duration_minutes)
          : undefined,
      room: String(r.room),
      campus: r.campus as CampusCode,
      examType: r.exam_type as ExamScheduleItem['examType'],
      notes: r.notes ? String(r.notes) : undefined,
    }));
  }

  // Course Grades & Transcript
  replaceCourseGrades(
    grades: Array<CourseGradeItem & { isDemo?: boolean }>,
    isDemoOnly = false,
  ): void {
    if (isDemoOnly) {
      this.dbManager.db.prepare('DELETE FROM course_grades WHERE is_demo = 1').run();
    } else {
      this.dbManager.db.prepare('DELETE FROM course_grades').run();
    }
    const stmt = this.dbManager.db.prepare(
      `INSERT OR REPLACE INTO course_grades (
        id, semester, course_code, course_name, credits,
        score_10, score_4, letter_grade, excluded_from_gpa, exclude_reason, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const g of grades) {
      stmt.run(
        g.id,
        g.semester,
        g.courseCode,
        g.courseName,
        g.credits,
        g.score10,
        g.score4,
        g.letterGrade,
        g.excludedFromGpa ? 1 : 0,
        g.excludeReason ?? null,
        g.isDemo ? 1 : 0,
      );
    }
  }

  getTranscriptOverview(): TranscriptOverview {
    const rows = this.dbManager.db
      .prepare('SELECT * FROM course_grades ORDER BY semester DESC, course_code ASC')
      .all();
    const courses: CourseGradeItem[] = rows.map((r) => ({
      id: String(r.id),
      semester: String(r.semester),
      courseCode: String(r.course_code),
      courseName: String(r.course_name),
      credits: Number(r.credits),
      score10: Number(r.score_10),
      score4: Number(r.score_4),
      letterGrade: String(r.letter_grade),
      excludedFromGpa: Boolean(r.excluded_from_gpa),
      excludeReason: r.exclude_reason ? String(r.exclude_reason) : undefined,
    }));
    return calculateTranscriptOverview(courses);
  }

  // Schedule Overrides (Đổi phòng, Báo nghỉ, Học bù, Chuyển Online)
  upsertScheduleOverride(
    ovr: Omit<ScheduleOverrideItem, 'id'> & { id?: string; isDemo?: boolean },
  ): ScheduleOverrideItem {
    const id = ovr.id ?? `ovr-${ovr.courseCode}-${ovr.targetDate}-${ovr.overrideType}`;
    this.dbManager.db
      .prepare(
        `INSERT INTO schedule_overrides (
          id, course_code, course_name, target_date, override_type,
          new_room, new_campus, start_period, end_period, start_time, end_time,
          note, source_item_id, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          course_name = excluded.course_name,
          override_type = excluded.override_type,
          new_room = excluded.new_room,
          new_campus = excluded.new_campus,
          start_period = excluded.start_period,
          end_period = excluded.end_period,
          start_time = excluded.start_time,
          end_time = excluded.end_time,
          note = excluded.note,
          source_item_id = excluded.source_item_id,
          is_demo = excluded.is_demo`,
      )
      .run(
        id,
        ovr.courseCode.toUpperCase(),
        ovr.courseName ?? null,
        ovr.targetDate,
        ovr.overrideType,
        ovr.newRoom ?? null,
        ovr.newCampus ?? null,
        ovr.startPeriod ?? null,
        ovr.endPeriod ?? null,
        ovr.startTime ?? null,
        ovr.endTime ?? null,
        ovr.note,
        ovr.sourceItemId ?? null,
        ovr.isDemo ? 1 : 0,
      );
    return this.getScheduleOverrides().find((o) => o.id === id)!;
  }

  getScheduleOverrides(): ScheduleOverrideItem[] {
    const rows = this.dbManager.db
      .prepare('SELECT * FROM schedule_overrides ORDER BY target_date ASC')
      .all();
    return rows.map((r) => ({
      id: String(r.id),
      courseCode: String(r.course_code),
      courseName: r.course_name ? String(r.course_name) : undefined,
      targetDate: String(r.target_date),
      overrideType: r.override_type as ScheduleOverrideItem['overrideType'],
      newRoom: r.new_room ? String(r.new_room) : undefined,
      newCampus: r.new_campus ? (r.new_campus as CampusCode) : undefined,
      startPeriod:
        r.start_period !== null && r.start_period !== undefined
          ? Number(r.start_period)
          : undefined,
      endPeriod:
        r.end_period !== null && r.end_period !== undefined
          ? Number(r.end_period)
          : undefined,
      startTime: r.start_time ? String(r.start_time) : undefined,
      endTime: r.end_time ? String(r.end_time) : undefined,
      note: String(r.note),
      sourceItemId: r.source_item_id ? String(r.source_item_id) : undefined,
    }));
  }

  deleteScheduleOverride(id: string): void {
    this.dbManager.db.prepare('DELETE FROM schedule_overrides WHERE id = ?').run(id);
  }

  private applyOverridesToDate(
    dateKey: string,
    baseClasses: WeeklyClassSession[],
    allOverrides: ScheduleOverrideItem[],
  ): {
    classes: CalendarClassInstance[];
    dayOverrides: ScheduleOverrideItem[];
  } {
    const dayOverrides = allOverrides.filter((o) => o.targetDate === dateKey);
    const classes: CalendarClassInstance[] = baseClasses.map((cls) => {
      const ovr = dayOverrides.find(
        (o) =>
          o.courseCode.toUpperCase() === cls.courseCode.toUpperCase() &&
          o.overrideType !== 'MAKEUP_CLASS',
      );
      if (!ovr) return { ...cls };
      return {
        ...cls,
        room: ovr.newRoom ?? cls.room,
        campus:
          ovr.overrideType === 'ONLINE_SWITCH'
            ? 'ONLINE'
            : ovr.newCampus && ovr.newCampus !== 'UNKNOWN'
              ? ovr.newCampus
              : cls.campus,
        override: ovr,
      };
    });

    for (const ovr of dayOverrides) {
      if (ovr.overrideType !== 'MAKEUP_CLASS') continue;
      const startP = ovr.startPeriod ?? 1;
      const endP = ovr.endPeriod ?? startP + 2;
      classes.push({
        id: `makeup-${ovr.id}`,
        courseCode: ovr.courseCode,
        courseName: ovr.courseName ?? `Học bù ${ovr.courseCode}`,
        dayOfWeek: 1,
        startPeriod: startP,
        endPeriod: endP,
        startTime: ovr.startTime ?? HCMUS_PERIOD_SCHEDULE[startP]?.start ?? '07:30',
        endTime: ovr.endTime ?? HCMUS_PERIOD_SCHEDULE[endP]?.end ?? '10:10',
        room: ovr.newRoom ?? 'Đang cập nhật',
        campus: ovr.newCampus ?? 'CS2',
        semester: 'Học bù',
        override: ovr,
        isMakeup: true,
      });
    }

    return { classes, dayOverrides };
  }

  // Monthly Locket Calendar Builder
  getMonthCalendar(year: number, month1Based: number): CalendarDayCell[] {
    const firstDay = new Date(year, month1Based - 1, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0 ... Sunday = 6
    const gridStart = new Date(year, month1Based - 1, 1 - startOffset);

    const lastDayOfMonth = new Date(year, month1Based, 0).getDate();
    const totalCells = startOffset + lastDayOfMonth > 35 ? 42 : 35;

    const allItems = this.getFeedItems({ limit: 500 });
    const allClasses = this.getWeeklyClasses();
    const allExams = this.getExamSchedules();
    const allOverrides = this.getScheduleOverrides();
    const todayKey = getTodayLocalKey();

    const entriesByDate = new Map<string, CalendarItemEntry[]>();
    const pushEntry = (key: string, entry: CalendarItemEntry) => {
      const list = entriesByDate.get(key) ?? [];
      if (!list.some((e) => e.item.id === entry.item.id && e.milestoneType === entry.milestoneType)) {
        list.push(entry);
        entriesByDate.set(key, list);
      }
    };

    for (const item of allItems) {
      const deadlineKey = item.deadlineAt ? toLocalDateKey(item.deadlineAt) : null;
      const eventKey = item.eventStartAt ? toLocalDateKey(item.eventStartAt) : null;

      if (deadlineKey && eventKey && deadlineKey !== eventKey) {
        pushEntry(deadlineKey, { item, milestoneType: 'DEADLINE_MILESTONE' });
        pushEntry(eventKey, { item, milestoneType: 'EVENT_OCCURRENCE' });
      } else if (
        deadlineKey &&
        (!eventKey ||
          item.category === 'DEADLINE' ||
          item.category === 'HOC_PHI' ||
          item.category === 'DRL')
      ) {
        pushEntry(deadlineKey, { item, milestoneType: 'DEADLINE_MILESTONE' });
      } else if (eventKey) {
        pushEntry(eventKey, { item, milestoneType: 'EVENT_OCCURRENCE' });
      } else if (deadlineKey) {
        pushEntry(deadlineKey, { item, milestoneType: 'DEADLINE_MILESTONE' });
      } else {
        pushEntry(toLocalDateKey(item.publishedAt), {
          item,
          milestoneType: 'EVENT_OCCURRENCE',
        });
      }
    }

    const examsByDate = new Map<string, ExamScheduleItem[]>();
    for (const ex of allExams) {
      const key = toLocalDateKey(ex.examDate);
      const list = examsByDate.get(key) ?? [];
      list.push(ex);
      examsByDate.set(key, list);
    }

    const cells: CalendarDayCell[] = [];
    for (let i = 0; i < totalCells; i++) {
      const d = new Date(
        gridStart.getFullYear(),
        gridStart.getMonth(),
        gridStart.getDate() + i,
      );
      const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const dayOfWeek = (((d.getDay() + 6) % 7) + 1) as WeeklyClassSession['dayOfWeek'];
      const inCurrentMonth = d.getMonth() === month1Based - 1;

      const dayEntries = entriesByDate.get(dateKey) ?? [];
      const dayItems = dayEntries.map((e) => e.item);
      const baseDayClasses = allClasses.filter((c) => c.dayOfWeek === dayOfWeek);
      const { classes: dayClasses, dayOverrides } = this.applyOverridesToDate(
        dateKey,
        baseDayClasses,
        allOverrides,
      );
      const dayExams = examsByDate.get(dateKey) ?? [];

      const campusSet = new Set<CampusCode>();
      for (const c of dayClasses) {
        // Cancelled class does not require physically commuting to its campus
        if (c.override?.overrideType !== 'CANCELLED') {
          campusSet.add(c.campus);
        }
      }
      for (const ex of dayExams) campusSet.add(ex.campus);
      for (const entry of dayEntries) {
        // Only physical event occurrences (not pure form/tuition deadlines) cause physical campus travel
        if (
          entry.milestoneType === 'EVENT_OCCURRENCE' &&
          entry.item.campus !== 'UNKNOWN'
        ) {
          campusSet.add(entry.item.campus);
        }
      }

      const campusesPresent = Array.from(campusSet);
      const conflict = detectSameDayCampusConflict(campusesPresent);

      const stickerSet = new Set<StickerType>();
      if (dayClasses.some((c) => c.override?.overrideType !== 'CANCELLED')) {
        stickerSet.add('CLASS');
      }
      if (dayOverrides.length > 0) stickerSet.add('OVERRIDE');
      if (dayExams.length > 0) stickerSet.add('EXAM');
      for (const entry of dayEntries) {
        if (entry.milestoneType === 'DEADLINE_MILESTONE') {
          stickerSet.add(entry.item.category === 'HOC_PHI' ? 'TUITION' : 'DEADLINE');
        } else {
          stickerSet.add(mapCategoryToSticker(entry.item.category));
        }
      }
      if (conflict.hasConflict) stickerSet.add('CONFLICT');

      cells.push({
        date: dateKey,
        dayOfMonth: d.getDate(),
        inCurrentMonth,
        isToday: dateKey === todayKey,
        items: dayItems,
        itemEntries: dayEntries,
        classes: dayClasses,
        exams: dayExams,
        overrides: dayOverrides,
        campusesPresent,
        hasCampusConflict: conflict.hasConflict,
        conflictDetail: conflict.detail,
        stickers: Array.from(stickerSet),
      });
    }

    return cells;
  }

  getCampusConflictForDate(dateKey: string): {
    hasConflict: boolean;
    detail?: string;
  } {
    const d = new Date(`${dateKey}T00:00:00`);
    if (Number.isNaN(d.getTime())) return { hasConflict: false };
    const dayOfWeek = (((d.getDay() + 6) % 7) + 1) as WeeklyClassSession['dayOfWeek'];

    const baseClasses = this.getWeeklyClasses().filter((c) => c.dayOfWeek === dayOfWeek);
    const { classes } = this.applyOverridesToDate(
      dateKey,
      baseClasses,
      this.getScheduleOverrides(),
    );
    const exams = this.getExamSchedules().filter(
      (ex) => toLocalDateKey(ex.examDate) === dateKey,
    );
    const items = this.getFeedItems({ limit: 500 }).filter((it) => {
      if (!it.eventStartAt) return false;
      return toLocalDateKey(it.eventStartAt) === dateKey;
    });

    const campuses: CampusCode[] = [
      ...classes
        .filter((c) => c.override?.overrideType !== 'CANCELLED')
        .map((c) => c.campus),
      ...exams.map((ex) => ex.campus),
      ...items.map((it) => it.campus),
    ];

    return detectSameDayCampusConflict(campuses);
  }

  // Sync logs
  saveConnectorStatus(status: ConnectorStatus): void {
    this.dbManager.db
      .prepare(
        `INSERT INTO sync_logs (source, label, connected, last_synced_at, last_error, items_synced_last_run)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(source) DO UPDATE SET
           label = excluded.label,
           connected = excluded.connected,
           last_synced_at = excluded.last_synced_at,
           last_error = excluded.last_error,
           items_synced_last_run = excluded.items_synced_last_run`,
      )
      .run(
        status.source,
        status.label,
        status.connected ? 1 : 0,
        status.lastSyncedAt ?? null,
        status.lastError ?? null,
        status.itemsSyncedLastRun,
      );
  }

  getConnectorStatuses(): ConnectorStatus[] {
    const rows = this.dbManager.db.prepare('SELECT * FROM sync_logs').all();
    return rows.map((r) => ({
      source: r.source as ConnectorStatus['source'],
      label: String(r.label),
      connected: Boolean(r.connected),
      lastSyncedAt: r.last_synced_at ? String(r.last_synced_at) : undefined,
      lastError: r.last_error ? String(r.last_error) : undefined,
      itemsSyncedLastRun: Number(r.items_synced_last_run ?? 0),
    }));
  }

  // Settings
  getSettings(secretFlags?: {
    hasGeminiApiKey?: boolean;
    hasMoodlePassword?: boolean;
    hasMoodleToken?: boolean;
    hasMoodleCookie?: boolean;
    hasGeneralMoodleToken?: boolean;
  }): AppSettings {
    const row = this.dbManager.db
      .prepare("SELECT value_json FROM app_settings WHERE key = 'main'")
      .get();

    const defaults: AppSettings = {
      preferredCampus: 'CS2',
      openAtStartup: true,
      quietHoursEnabled: false,
      quietHoursStart: '23:00',
      quietHoursEnd: '06:30',
      syncIntervalMinutes: 15,
      geminiEnabled: true,
      hasGeminiApiKey: false,
      useDemoData: true,
      lecturerEmails: [...DEFAULT_OFFICIAL_SENDERS],
      pinnedFbGroups: [...DEFAULT_PINNED_FB_GROUPS],
      trustedFbAuthors: [...DEFAULT_TRUSTED_FB_AUTHORS],
      generalMoodleUrl: 'https://courses.hcmus.edu.vn',
      enableFitMoodle: false,
      useCustomCursor: true,
      extensionPairToken: 'ustodate-local-' + EXTENSION_BRIDGE_PORT,
      customFilterRule: DEFAULT_FILTER_RULE,
      themeMode: 'MORNING',
    };

    if (!row) {
      this.saveSettings(defaults);
      return { ...defaults, ...secretFlags };
    }

    const parsed = JSON.parse(String(row.value_json)) as Partial<AppSettings>;
    return {
      ...defaults,
      ...parsed,
      ...secretFlags,
    };
  }

  saveSettings(settings: AppSettings): AppSettings {
    const toStore = { ...settings };
    this.dbManager.db
      .prepare(
        `INSERT INTO app_settings (key, value_json) VALUES ('main', ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`,
      )
      .run(JSON.stringify(toStore));
    return toStore;
  }

  getMetaFlag(key: string): string | undefined {
    const row = this.dbManager.db
      .prepare('SELECT value_json FROM app_settings WHERE key = ?')
      .get(`meta:${key}`);
    return row ? String(row.value_json) : undefined;
  }

  setMetaFlag(key: string, val: string): void {
    this.dbManager.db
      .prepare(
        `INSERT INTO app_settings (key, value_json) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`,
      )
      .run(`meta:${key}`, val);
  }

  clearDemoData(): void {
    this.dbManager.db
      .prepare(
        `DELETE FROM academic_items_fts
         WHERE item_id IN (SELECT id FROM academic_items WHERE is_demo = 1)`,
      )
      .run();
    this.dbManager.db.prepare('DELETE FROM academic_items WHERE is_demo = 1').run();
    this.dbManager.db.prepare('DELETE FROM weekly_classes WHERE is_demo = 1').run();
    this.dbManager.db.prepare('DELETE FROM exam_schedules WHERE is_demo = 1').run();
    this.dbManager.db.prepare('DELETE FROM course_grades WHERE is_demo = 1').run();
    this.dbManager.db.prepare('DELETE FROM schedule_overrides WHERE is_demo = 1').run();
  }

  private deleteItemsByIds(ids: string[]): number {
    if (ids.length === 0) return 0;
    const placeholders = ids.map(() => '?').join(', ');
    this.dbManager.db
      .prepare(`DELETE FROM academic_items_fts WHERE item_id IN (${placeholders})`)
      .run(...ids);
    const res = this.dbManager.db
      .prepare(`DELETE FROM academic_items WHERE id IN (${placeholders})`)
      .run(...ids);
    return Number(res.changes ?? ids.length);
  }

  /**
   * Prunes stale unpinned non-demo items for a snapshot-based source (Moodle)
   * that are no longer present in the latest synced snapshot.
   */
  reconcileSourceItems(source: SourceType, activeExternalIds: string[]): number {
    const rows = this.dbManager.db
      .prepare(
        'SELECT id, external_id FROM academic_items WHERE source = ? AND is_demo = 0 AND is_pinned = 0',
      )
      .all(source);
    const activeSet = new Set(activeExternalIds);
    const staleIds = rows
      .filter((r) => !activeSet.has(String(r.external_id)))
      .map((r) => String(r.id));
    return this.deleteItemsByIds(staleIds);
  }

  /**
   * Removes all data originating from a disconnected source channel.
   */
  clearSourceData(source: SourceType): number {
    const rows = this.dbManager.db
      .prepare('SELECT id FROM academic_items WHERE source = ? AND is_demo = 0')
      .all(source);
    let removed = this.deleteItemsByIds(rows.map((r) => String(r.id)));
    this.dbManager.db.prepare('DELETE FROM sync_logs WHERE source = ?').run(source);

    if (source === 'HCMUS_PORTAL') {
      const c1 = this.dbManager.db.prepare('DELETE FROM weekly_classes WHERE is_demo = 0').run();
      const c2 = this.dbManager.db.prepare('DELETE FROM exam_schedules WHERE is_demo = 0').run();
      const c3 = this.dbManager.db.prepare('DELETE FROM course_grades WHERE is_demo = 0').run();
      const c4 = this.dbManager.db.prepare('DELETE FROM schedule_overrides WHERE is_demo = 0').run();
      removed +=
        Number(c1.changes ?? 0) +
        Number(c2.changes ?? 0) +
        Number(c3.changes ?? 0) +
        Number(c4.changes ?? 0);
    }
    return removed;
  }

  /**
   * Deletes expired or all non-pinned synced items so old clutter never accumulates.
   */
  purgeCachedItems(mode: 'EXPIRED_ONLY' | 'ALL_SYNCED'): number {
    if (mode === 'ALL_SYNCED') {
      const rows = this.dbManager.db
        .prepare('SELECT id FROM academic_items WHERE is_demo = 0 AND is_pinned = 0')
        .all();
      return this.deleteItemsByIds(rows.map((r) => String(r.id)));
    }

    const todayKey = getTodayLocalKey();
    const rows = this.dbManager.db
      .prepare('SELECT id, deadline_at, event_start_at FROM academic_items WHERE is_demo = 0 AND is_pinned = 0')
      .all();
    const expiredIds: string[] = [];
    for (const r of rows) {
      const iso = r.deadline_at
        ? String(r.deadline_at)
        : r.event_start_at
          ? String(r.event_start_at)
          : null;
      if (!iso) continue;
      if (toLocalDateKey(iso) < todayKey) {
        expiredIds.push(String(r.id));
      }
    }
    return this.deleteItemsByIds(expiredIds);
  }

  /**
   * One-time migration cleanup for legacy fake DOM items & duplicate Moodle entries.
   */
  cleanupLegacyDuplicateItems(): number {
    const domRows = this.dbManager.db
      .prepare("SELECT id FROM academic_items WHERE external_id LIKE '%-web-dom-%' AND is_pinned = 0")
      .all();
    let removed = this.deleteItemsByIds(domRows.map((r) => String(r.id)));

    const allRows = this.dbManager.db
      .prepare(
        `SELECT * FROM academic_items
         WHERE is_demo = 0 AND source IN ('HCMUS_MOODLE', 'FIT_MOODLE')
         ORDER BY is_pinned DESC, updated_at DESC`,
      )
      .all()
      .map((r) => this.rowToItem(r));

    const seenKeys = new Set<string>();
    const dupIds: string[] = [];
    for (const item of allRows) {
      const key = `${item.source}|${(item.courseCode ?? '').trim().toUpperCase()}|${cleanMoodleTitle(item.title).toLowerCase()}`;
      if (seenKeys.has(key)) {
        if (!item.isPinned) dupIds.push(item.id);
      } else {
        seenKeys.add(key);
      }
    }
    removed += this.deleteItemsByIds(dupIds);
    return removed;
  }

  countItems(): number {
    const row = this.dbManager.db
      .prepare('SELECT COUNT(*) AS cnt FROM academic_items')
      .get();
    return Number(row?.cnt ?? 0);
  }
}
