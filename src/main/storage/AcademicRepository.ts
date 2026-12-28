import { randomUUID } from 'node:crypto';
import {
  DEFAULT_OFFICIAL_SENDERS,
  DEFAULT_PINNED_FB_GROUPS,
  DEFAULT_TRUSTED_FB_AUTHORS,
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
import {
  calculateTranscriptOverview,
  convertScore10To4,
  isNonGpaCourse,
} from '../connectors/GpaCalculator';
import {
  buildCanonicalMoodleExternalId,
  cleanMoodleTitle,
  decodeHtmlEntities,
  extractMoodleModuleKey,
  inferMoodleSourceFromUrl,
  isEquivalentMoodleItem,
  isRedundantMoodleSummary,
  normalizeMoodleSourceTags,
} from '../connectors/moodleEventUtils';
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

  private refreshFtsEntry(
    id: string,
    item: {
      title: string;
      summary: string;
      rawContent: string;
      courseCode?: string;
      lecturerName?: string;
      senderEmail?: string;
      locationText?: string;
      campus: string;
      category: string;
      tags: string[];
      attachmentNames: string[];
    },
  ): void {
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
  }

  upsertItem(
    item: Omit<UnifiedAcademicItem, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      isDemo?: boolean;
    },
  ): UnifiedAcademicItem {
    const now = new Date().toISOString();
    const isMoodle =
      item.source === 'HCMUS_MOODLE' || item.source === 'FIT_MOODLE';

    if (isMoodle && !item.isDemo) {
      const allMoodle = this.dbManager.db
        .prepare(
          "SELECT * FROM academic_items WHERE is_demo = 0 AND source IN ('HCMUS_MOODLE', 'FIT_MOODLE')",
        )
        .all()
        .map((r) => this.rowToItem(r));

      const incomingCourse = item.courseCode
        ? decodeHtmlEntities(item.courseCode).trim()
        : undefined;
      const incomingTitleClean = cleanMoodleTitle(item.title);
      const matches = allMoodle.filter(
        (c) =>
          (c.source === item.source && c.externalId === item.externalId) ||
          isEquivalentMoodleItem(c, {
            title: item.title,
            courseCode: incomingCourse,
            sourceUrl: item.sourceUrl,
          }),
      );

      if (matches.length > 0) {
        const primary =
          matches.find(
            (c) => c.source === item.source && c.externalId === item.externalId,
          ) ??
          matches.find((c) => c.source === 'FIT_MOODLE') ??
          matches[0];

        const extraIds = matches
          .filter((m) => m.id !== primary.id)
          .map((m) => m.id);
        if (extraIds.length > 0) {
          this.deleteItemsByIds(extraIds);
        }

        const hasFitUrl =
          item.sourceUrl?.toLowerCase().includes('fit.hcmus.edu.vn') ||
          primary.sourceUrl?.toLowerCase().includes('fit.hcmus.edu.vn');
        const resolvedSource =
          item.source === 'FIT_MOODLE' ||
          primary.source === 'FIT_MOODLE' ||
          hasFitUrl
            ? 'FIT_MOODLE'
            : 'HCMUS_MOODLE';

        const primaryHasMod = Boolean(extractMoodleModuleKey(primary.sourceUrl));
        const incomingHasMod = Boolean(extractMoodleModuleKey(item.sourceUrl));

        const resolvedSourceUrl = incomingHasMod
          ? item.sourceUrl
          : primaryHasMod
            ? primary.sourceUrl
            : resolvedSource === 'FIT_MOODLE' &&
                primary.sourceUrl?.toLowerCase().includes('fit.hcmus.edu.vn') &&
                !item.sourceUrl?.toLowerCase().includes('fit.hcmus.edu.vn')
              ? primary.sourceUrl
              : (item.sourceUrl ?? primary.sourceUrl);

        let resolvedExternalId: string;
        if (primary.source === resolvedSource && primaryHasMod && !incomingHasMod) {
          resolvedExternalId = primary.externalId;
        } else if (item.source === resolvedSource) {
          resolvedExternalId = item.externalId;
        } else {
          resolvedExternalId = buildCanonicalMoodleExternalId({
            source: resolvedSource,
            url: resolvedSourceUrl,
            courseCode: incomingCourse ?? primary.courseCode,
            cleanTitle: incomingTitleClean,
            fallbackId: item.externalId,
          });
        }

        const resolvedCourseCode =
          (incomingCourse &&
          incomingCourse.length >= (primary.courseCode?.length ?? 0)
            ? incomingCourse
            : decodeHtmlEntities(primary.courseCode ?? '').trim()) || undefined;
        const cleanTitle =
          incomingTitleClean || cleanMoodleTitle(primary.title);
        const resolvedTitle =
          resolvedCourseCode &&
          !cleanTitle.toUpperCase().includes(resolvedCourseCode.toUpperCase())
            ? `[${resolvedCourseCode}] ${cleanTitle}`
            : cleanTitle;

        const incomingSummary = decodeHtmlEntities(item.summary).trim();
        const primarySummary = decodeHtmlEntities(primary.summary).trim();
        const resolvedSummary =
          isRedundantMoodleSummary(resolvedTitle, incomingSummary) &&
          !isRedundantMoodleSummary(resolvedTitle, primarySummary)
            ? primarySummary
            : incomingSummary || primarySummary;

        const incomingRaw = decodeHtmlEntities(item.rawContent).trim();
        const primaryRaw = decodeHtmlEntities(primary.rawContent).trim();
        const resolvedRawContent =
          isRedundantMoodleSummary(resolvedTitle, incomingRaw) &&
          !isRedundantMoodleSummary(resolvedTitle, primaryRaw)
            ? primaryRaw
            : incomingRaw || primaryRaw;

        const mergedIsPinned =
          matches.some((m) => m.isPinned) || item.isPinned;
        const mergedIsRead = matches.some((m) => m.isRead) || item.isRead;
        const resolvedTags = normalizeMoodleSourceTags(
          [...primary.tags, ...item.tags],
          resolvedSource,
          resolvedCourseCode,
        );

        const collision = this.dbManager.db
          .prepare(
            'SELECT id FROM academic_items WHERE source = ? AND external_id = ? AND id != ?',
          )
          .all(resolvedSource, resolvedExternalId, primary.id);
        if (collision.length > 0) {
          this.deleteItemsByIds(collision.map((r) => String(r.id)));
        }

        this.dbManager.db
          .prepare(
            `UPDATE academic_items SET
              external_id = ?, source = ?, category = ?, title = ?, raw_content = ?, summary = ?,
              course_code = ?, lecturer_name = ?, sender_email = ?, published_at = ?, event_start_at = ?,
              event_end_at = ?, deadline_at = ?, campus = ?, location_text = ?, registration_url = ?,
              source_url = ?, attachment_names = ?, tags = ?, priority_score = ?, is_read = ?, is_pinned = ?,
              is_important = ?, summarized_by = ?, content_hash = ?, is_demo = ?, updated_at = ?
            WHERE id = ?`,
          )
          .run(
            resolvedExternalId,
            resolvedSource,
            item.category,
            resolvedTitle,
            resolvedRawContent,
            resolvedSummary,
            resolvedCourseCode ?? null,
            item.lecturerName ?? primary.lecturerName ?? null,
            item.senderEmail ?? primary.senderEmail ?? null,
            item.publishedAt,
            item.eventStartAt ?? null,
            item.eventEndAt ?? null,
            item.deadlineAt ?? primary.deadlineAt ?? null,
            item.campus,
            item.locationText ?? primary.locationText ?? null,
            item.registrationUrl ?? primary.registrationUrl ?? null,
            resolvedSourceUrl ?? null,
            JSON.stringify(item.attachmentNames),
            JSON.stringify(resolvedTags),
            item.priorityScore,
            mergedIsRead ? 1 : 0,
            mergedIsPinned ? 1 : 0,
            item.isImportant ? 1 : 0,
            item.summarizedBy,
            item.contentHash,
            0,
            now,
            primary.id,
          );

        this.refreshFtsEntry(primary.id, {
          ...item,
          title: resolvedTitle,
          summary: resolvedSummary,
          rawContent: resolvedRawContent,
          courseCode: resolvedCourseCode,
          tags: resolvedTags,
        });

        return this.getItemById(primary.id)!;
      }
    }

    const resolvedSource = isMoodle
      ? inferMoodleSourceFromUrl(item.sourceUrl, item.source as 'HCMUS_MOODLE' | 'FIT_MOODLE')
      : item.source;
    const resolvedCourseCode = isMoodle && item.courseCode
      ? decodeHtmlEntities(item.courseCode).trim() || undefined
      : item.courseCode;
    const resolvedTitle = isMoodle
      ? (() => {
          const clean = cleanMoodleTitle(item.title);
          return resolvedCourseCode &&
            !clean.toUpperCase().includes(resolvedCourseCode.toUpperCase())
            ? `[${resolvedCourseCode}] ${clean}`
            : clean;
        })()
      : item.title;
    const resolvedSummary = isMoodle
      ? decodeHtmlEntities(item.summary).trim()
      : item.summary;
    const resolvedRawContent = isMoodle
      ? decodeHtmlEntities(item.rawContent).trim()
      : item.rawContent;
    const resolvedTags = isMoodle
      ? normalizeMoodleSourceTags(
          item.tags,
          resolvedSource as 'HCMUS_MOODLE' | 'FIT_MOODLE',
          resolvedCourseCode,
        )
      : item.tags;

    const existing = this.getItemBySourceExternalId(resolvedSource, item.externalId);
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
        item.externalId,
        resolvedSource,
        item.category,
        resolvedTitle,
        resolvedRawContent,
        resolvedSummary,
        resolvedCourseCode ?? null,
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
        JSON.stringify(resolvedTags),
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

    this.refreshFtsEntry(id, {
      ...item,
      title: resolvedTitle,
      summary: resolvedSummary,
      rawContent: resolvedRawContent,
      courseCode: resolvedCourseCode,
      tags: resolvedTags,
    });

    return this.getItemById(id)!;
  }

  claimDeadlineReminders(now = Date.now()): UnifiedAcademicItem[] {
    const db = this.dbManager.db;
    const rows = db.prepare(`
      SELECT a.* FROM academic_items a
      LEFT JOIN deadline_reminders r ON r.item_id = a.id
      WHERE a.is_demo = 0 AND a.deadline_at IS NOT NULL
        AND julianday(a.deadline_at) > julianday(?)
        AND julianday(a.deadline_at) <= julianday(?)
        AND r.deadline_at IS NOT a.deadline_at
      ORDER BY julianday(a.deadline_at)
    `).all(new Date(now).toISOString(), new Date(now + 86400000).toISOString());
    const mark = db.prepare('INSERT OR REPLACE INTO deadline_reminders VALUES (?, ?)');
    return rows.map(row => {
      mark.run(row.id, row.deadline_at);
      return this.rowToItem(row);
    });
  }

  getFeedItems(options?: {
    includeUnread?: boolean;
    id?: string;
    upcoming?: boolean;
    now?: number;
    categories?: ItemCategory[];
    campuses?: CampusCode[];
    onlyImportant?: boolean;
    limit?: number;
  }): UnifiedAcademicItem[] {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (options?.id) {
      conditions.push('id = ?');
      params.push(options.id);
    }
    if (options?.upcoming) {
      const now = options.now ?? Date.now();
      conditions.push(`(julianday(deadline_at) BETWEEN julianday(?) AND julianday(?)
        OR julianday(event_start_at) BETWEEN julianday(?) AND julianday(?))`);
      const from = new Date(now).toISOString();
      const until = new Date(now + 14 * 86400000).toISOString();
      params.push(from, until, from, until);
    }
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
    const limit = options?.limit ?? (options?.upcoming ? -1 : 100);
    params.push(limit);

    if (options?.includeUnread && !where) {
      // Keep the badge and filters complete even when new items exceed the feed limit.
      return this.dbManager.db.prepare(`
        SELECT * FROM academic_items WHERE is_read = 0 OR is_pinned = 1 OR id IN (
          SELECT id FROM academic_items ORDER BY julianday(published_at) DESC LIMIT ?
        )
        ORDER BY is_pinned DESC, (is_important AND NOT is_read) DESC,
                 julianday(published_at) DESC, priority_score DESC
      `).all(limit).map(row => this.rowToItem(row));
    }
    const rows = this.dbManager.db
      .prepare(
        `SELECT * FROM academic_items ${where}
         ORDER BY is_pinned DESC, julianday(published_at) DESC, priority_score DESC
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

  deleteItem(id: string): void {
    this.deleteItemsByIds([id]);
  }

  markAllItemsRead(): number {
    const res = this.dbManager.db
      .prepare('UPDATE academic_items SET is_read = 1 WHERE is_read = 0')
      .run();
    return Number(res.changes ?? 0);
  }

  // Weekly Classes
  replaceWeeklyClasses(
    classes: Array<WeeklyClassSession & { isDemo?: boolean }>,
    isDemoOnly = false,
  ): void {
    if (isDemoOnly) {
      this.dbManager.db.prepare('DELETE FROM weekly_classes WHERE is_demo = 1').run();
    } else {
      this.dbManager.db
        .prepare("DELETE FROM weekly_classes WHERE id NOT LIKE 'manual-%'")
        .run();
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
      this.dbManager.db
        .prepare("DELETE FROM exam_schedules WHERE id NOT LIKE 'manual-%'")
        .run();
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
      this.dbManager.db
        .prepare("DELETE FROM course_grades WHERE id NOT LIKE 'manual-%'")
        .run();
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

  upsertWeeklyClass(
    cls: Omit<WeeklyClassSession, 'id'> & { id?: string },
  ): WeeklyClassSession {
    const id = cls.id ?? `manual-cls-${randomUUID().slice(0, 8)}`;
    const startTime =
      cls.startTime ||
      HCMUS_PERIOD_SCHEDULE[cls.startPeriod]?.start ||
      '07:30';
    const endTime =
      cls.endTime || HCMUS_PERIOD_SCHEDULE[cls.endPeriod]?.end || '11:00';
    const courseCode = cls.courseCode.trim().toUpperCase();

    this.dbManager.db
      .prepare(
        `INSERT INTO weekly_classes (
          id, course_code, course_name, day_of_week, start_period, end_period,
          start_time, end_time, room, campus, lecturer, semester, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
        ON CONFLICT(id) DO UPDATE SET
          course_code = excluded.course_code,
          course_name = excluded.course_name,
          day_of_week = excluded.day_of_week,
          start_period = excluded.start_period,
          end_period = excluded.end_period,
          start_time = excluded.start_time,
          end_time = excluded.end_time,
          room = excluded.room,
          campus = excluded.campus,
          lecturer = excluded.lecturer,
          semester = excluded.semester,
          is_demo = 0`,
      )
      .run(
        id,
        courseCode,
        cls.courseName.trim(),
        cls.dayOfWeek,
        cls.startPeriod,
        cls.endPeriod,
        startTime,
        endTime,
        cls.room.trim(),
        cls.campus,
        cls.lecturer?.trim() || null,
        cls.semester.trim() || 'Học kỳ hiện tại',
      );

    return {
      ...cls,
      id,
      courseCode,
      startTime,
      endTime,
    };
  }

  deleteWeeklyClass(id: string): void {
    this.dbManager.db.prepare('DELETE FROM weekly_classes WHERE id = ?').run(id);
  }

  upsertExamSchedule(
    exam: Omit<ExamScheduleItem, 'id'> & { id?: string },
  ): ExamScheduleItem {
    const id = exam.id ?? `manual-ex-${randomUUID().slice(0, 8)}`;
    const courseCode = exam.courseCode.trim().toUpperCase();

    this.dbManager.db
      .prepare(
        `INSERT INTO exam_schedules (
          id, course_code, course_name, exam_date, start_time,
          duration_minutes, room, campus, exam_type, notes, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
        ON CONFLICT(id) DO UPDATE SET
          course_code = excluded.course_code,
          course_name = excluded.course_name,
          exam_date = excluded.exam_date,
          start_time = excluded.start_time,
          duration_minutes = excluded.duration_minutes,
          room = excluded.room,
          campus = excluded.campus,
          exam_type = excluded.exam_type,
          notes = excluded.notes,
          is_demo = 0`,
      )
      .run(
        id,
        courseCode,
        exam.courseName.trim(),
        exam.examDate,
        exam.startTime,
        exam.durationMinutes ?? 90,
        exam.room.trim(),
        exam.campus,
        exam.examType,
        exam.notes?.trim() || null,
      );

    return {
      ...exam,
      id,
      courseCode,
    };
  }

  deleteExamSchedule(id: string): void {
    this.dbManager.db.prepare('DELETE FROM exam_schedules WHERE id = ?').run(id);
  }

  upsertCourseGrade(input: {
    id?: string;
    semester: string;
    courseCode: string;
    courseName: string;
    credits: number;
    score10: number;
  }): TranscriptOverview {
    const id = input.id ?? `manual-grade-${randomUUID().slice(0, 8)}`;
    const courseCode = input.courseCode.trim().toUpperCase();
    const courseName = input.courseName.trim();
    const conv = convertScore10To4(input.score10);
    const nonGpa = isNonGpaCourse(courseCode, courseName);

    this.dbManager.db
      .prepare(
        `INSERT INTO course_grades (
          id, semester, course_code, course_name, credits,
          score_10, score_4, letter_grade, excluded_from_gpa, exclude_reason, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
        ON CONFLICT(id) DO UPDATE SET
          semester = excluded.semester,
          course_code = excluded.course_code,
          course_name = excluded.course_name,
          credits = excluded.credits,
          score_10 = excluded.score_10,
          score_4 = excluded.score_4,
          letter_grade = excluded.letter_grade,
          excluded_from_gpa = excluded.excluded_from_gpa,
          exclude_reason = excluded.exclude_reason,
          is_demo = 0`,
      )
      .run(
        id,
        input.semester.trim() || 'Học kỳ hiện tại',
        courseCode,
        courseName,
        input.credits,
        input.score10,
        conv.score4,
        conv.letter,
        nonGpa.excluded ? 1 : 0,
        nonGpa.reason ?? null,
      );

    return this.getTranscriptOverview();
  }

  deleteCourseGrade(id: string): TranscriptOverview {
    this.dbManager.db.prepare('DELETE FROM course_grades WHERE id = ?').run(id);
    return this.getTranscriptOverview();
  }

  exportBackupSnapshot() {
    return {
      exportedAt: new Date().toISOString(),
      appVersion: '1.0.0',
      items: this.getFeedItems({ limit: 2000 }),
      classes: this.getWeeklyClasses(),
      exams: this.getExamSchedules(),
      transcript: this.getTranscriptOverview(),
      overrides: this.getScheduleOverrides(),
    };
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

    // Include older published notices with dates in this grid, regardless of feed rank.
    const first = Date.UTC(year, month1Based - 1, 1 - startOffset, -7);
    const from = new Date(first).toISOString();
    const until = new Date(first + totalCells * 86400000 - 1).toISOString();
    const allItems = this.dbManager.db.prepare(`
      SELECT * FROM academic_items WHERE
        julianday(deadline_at) BETWEEN julianday(?) AND julianday(?)
        OR julianday(event_start_at) BETWEEN julianday(?) AND julianday(?)
        OR (deadline_at IS NULL AND event_start_at IS NULL
          AND julianday(published_at) BETWEEN julianday(?) AND julianday(?))
      ORDER BY is_pinned DESC, priority_score DESC, published_at DESC
    `).all(from, until, from, until, from, until).map(row => this.rowToItem(row));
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
      useDemoData: false,
      lecturerEmails: [...DEFAULT_OFFICIAL_SENDERS],
      pinnedFbGroups: [...DEFAULT_PINNED_FB_GROUPS],
      trustedFbAuthors: [...DEFAULT_TRUSTED_FB_AUTHORS],
      generalMoodleUrl: 'https://courses.hcmus.edu.vn',
      enableFitMoodle: false,
      useCustomCursor: true,
      extensionPairToken: '',
      customFilterRule: DEFAULT_FILTER_RULE,
      themeMode: 'MORNING',
    };

    if (!row) {
      defaults.extensionPairToken = randomUUID();
      this.saveSettings(defaults);
      return { ...defaults, ...secretFlags };
    }

    const parsed = JSON.parse(String(row.value_json)) as Partial<AppSettings>;
    if (parsed.enableFitMoodle === undefined && (parsed.fitMoodleSessionConnected || parsed.fitMoodleIcsUrl || parsed.hasMoodleToken)) {
      parsed.enableFitMoodle = true;
    }
    // Replace shared legacy codes exactly once, including on existing installs.
    if (!parsed.extensionPairToken?.trim() || parsed.extensionPairToken.startsWith('ustodate-local-')) {
      parsed.extensionPairToken = randomUUID();
      this.saveSettings({ ...defaults, ...parsed });
    }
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
   * Moodle pages and exports can be partial. Only prune past, unpinned items
   * that are no longer present in the latest synced snapshot.
   */
  reconcileSourceItems(source: SourceType, activeExternalIds: string[]): number {
    const rows = this.dbManager.db
      .prepare(
        `SELECT id, external_id FROM academic_items
         WHERE source = ? AND is_demo = 0 AND is_pinned = 0
           AND julianday(COALESCE(deadline_at, event_start_at, published_at)) < julianday('now')
           AND (event_start_at IS NULL OR julianday(event_start_at) < julianday('now'))`,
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
      const c1 = this.dbManager.db.prepare("DELETE FROM weekly_classes WHERE is_demo = 0 AND id NOT LIKE 'manual-%'").run();
      const c2 = this.dbManager.db.prepare("DELETE FROM exam_schedules WHERE is_demo = 0 AND id NOT LIKE 'manual-%'").run();
      const c3 = this.dbManager.db.prepare("DELETE FROM course_grades WHERE is_demo = 0 AND id NOT LIKE 'manual-%'").run();
      removed +=
        Number(c1.changes ?? 0) +
        Number(c2.changes ?? 0) +
        Number(c3.changes ?? 0);
    }
    return removed;
  }

  /**
   * Deletes expired or all non-pinned synced items so old clutter never accumulates.
   */
  purgeCachedItems(mode: 'EXPIRED_ONLY' | 'ALL_SYNCED'): number {
    if (mode === 'ALL_SYNCED') {
      const rows = this.dbManager.db
        .prepare("SELECT id FROM academic_items WHERE is_demo = 0 AND is_pinned = 0 AND source <> 'MANUAL'")
        .all();
      return this.deleteItemsByIds(rows.map((r) => String(r.id)));
    }

    const todayKey = getTodayLocalKey();
    const rows = this.dbManager.db
      .prepare("SELECT id, deadline_at, event_start_at FROM academic_items WHERE is_demo = 0 AND is_pinned = 0 AND source <> 'MANUAL'")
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
   * Startup and migration cleanup for legacy DOM items, HTML entities, and
   * cross-source (HCMUS_MOODLE + FIT_MOODLE) duplicate Moodle deadlines.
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

    const clusters: UnifiedAcademicItem[][] = [];
    for (const row of allRows) {
      const target = clusters.find((cluster) =>
        cluster.some((member) => isEquivalentMoodleItem(member, row)),
      );
      if (target) {
        target.push(row);
      } else {
        clusters.push([row]);
      }
    }

    const scoreRow = (r: UnifiedAcademicItem): number =>
      (r.isPinned ? 100 : 0) +
      (r.source === 'FIT_MOODLE' ||
      r.sourceUrl?.toLowerCase().includes('fit.hcmus.edu.vn')
        ? 40
        : 0) +
      (extractMoodleModuleKey(r.sourceUrl) ? 30 : 0) +
      (!isRedundantMoodleSummary(r.title, r.summary) ? 20 : 0);

    for (const cluster of clusters) {
      const sorted = [...cluster].sort((a, b) => {
        const diff = scoreRow(b) - scoreRow(a);
        if (diff !== 0) return diff;
        return b.updatedAt.localeCompare(a.updatedAt);
      });

      const survivor = sorted[0];
      const losers = sorted.slice(1).filter((r) => !r.isPinned);
      if (losers.length > 0) {
        removed += this.deleteItemsByIds(losers.map((r) => r.id));
      }

      const mergedPinned = sorted.some((r) => r.isPinned);
      const mergedRead = sorted.some((r) => r.isRead);
      const hasFit = sorted.some(
        (r) =>
          r.source === 'FIT_MOODLE' ||
          r.sourceUrl?.toLowerCase().includes('fit.hcmus.edu.vn'),
      );
      const survivorExplicitGeneralMod =
        Boolean(extractMoodleModuleKey(survivor.sourceUrl)) &&
        survivor.source === 'HCMUS_MOODLE' &&
        !survivor.sourceUrl?.toLowerCase().includes('fit.hcmus.edu.vn');
      const resolvedSource: 'HCMUS_MOODLE' | 'FIT_MOODLE' =
        hasFit && !survivorExplicitGeneralMod
          ? 'FIT_MOODLE'
          : (survivor.source as 'HCMUS_MOODLE' | 'FIT_MOODLE');

      const resolvedCourseCode =
        sorted
          .map((r) => decodeHtmlEntities(r.courseCode ?? '').trim())
          .filter(Boolean)
          .sort((a, b) => b.length - a.length)[0] || undefined;

      const cleanTitle = cleanMoodleTitle(survivor.title);
      const resolvedTitle =
        resolvedCourseCode &&
        !cleanTitle.toUpperCase().includes(resolvedCourseCode.toUpperCase())
          ? `[${resolvedCourseCode}] ${cleanTitle}`
          : cleanTitle;

      const resolvedSourceUrl =
        sorted.find((r) => Boolean(extractMoodleModuleKey(r.sourceUrl)))
          ?.sourceUrl ??
        sorted.find((r) =>
          resolvedSource === 'FIT_MOODLE'
            ? r.sourceUrl?.toLowerCase().includes('fit.hcmus.edu.vn')
            : r.source === resolvedSource,
        )?.sourceUrl ??
        survivor.sourceUrl;

      const richSummaryRow = sorted.find(
        (r) => !isRedundantMoodleSummary(resolvedTitle, r.summary),
      );
      const resolvedSummary = decodeHtmlEntities(
        richSummaryRow?.summary ?? survivor.summary,
      ).trim();

      const richRawRow = sorted.find(
        (r) => !isRedundantMoodleSummary(resolvedTitle, r.rawContent),
      );
      const resolvedRawContent = decodeHtmlEntities(
        richRawRow?.rawContent ?? survivor.rawContent,
      ).trim();

      const resolvedDeadlineAt =
        survivor.deadlineAt ?? sorted.find((r) => r.deadlineAt)?.deadlineAt;
      const resolvedTags = normalizeMoodleSourceTags(
        sorted.flatMap((r) => r.tags),
        resolvedSource,
        resolvedCourseCode,
      );

      const resolvedExternalId =
        survivor.source === resolvedSource
          ? survivor.externalId
          : buildCanonicalMoodleExternalId({
              source: resolvedSource,
              url: resolvedSourceUrl,
              courseCode: resolvedCourseCode,
              cleanTitle,
              fallbackId: survivor.externalId,
            });

      const changed =
        resolvedSource !== survivor.source ||
        resolvedExternalId !== survivor.externalId ||
        resolvedTitle !== survivor.title ||
        resolvedSummary !== survivor.summary ||
        resolvedRawContent !== survivor.rawContent ||
        resolvedSourceUrl !== survivor.sourceUrl ||
        resolvedCourseCode !== survivor.courseCode ||
        resolvedDeadlineAt !== survivor.deadlineAt ||
        mergedPinned !== survivor.isPinned ||
        mergedRead !== survivor.isRead ||
        JSON.stringify(resolvedTags) !== JSON.stringify(survivor.tags);

      if (changed) {
        const collision = this.dbManager.db
          .prepare(
            'SELECT id FROM academic_items WHERE source = ? AND external_id = ? AND id != ?',
          )
          .all(resolvedSource, resolvedExternalId, survivor.id);
        if (collision.length > 0) {
          removed += this.deleteItemsByIds(collision.map((r) => String(r.id)));
        }

        this.dbManager.db
          .prepare(
            `UPDATE academic_items SET
              external_id = ?, source = ?, title = ?, raw_content = ?, summary = ?,
              course_code = ?, deadline_at = ?, source_url = ?, tags = ?,
              is_pinned = ?, is_read = ?
            WHERE id = ?`,
          )
          .run(
            resolvedExternalId,
            resolvedSource,
            resolvedTitle,
            resolvedRawContent,
            resolvedSummary,
            resolvedCourseCode ?? null,
            resolvedDeadlineAt ?? null,
            resolvedSourceUrl ?? null,
            JSON.stringify(resolvedTags),
            mergedPinned ? 1 : 0,
            mergedRead ? 1 : 0,
            survivor.id,
          );

        this.refreshFtsEntry(survivor.id, {
          ...survivor,
          title: resolvedTitle,
          summary: resolvedSummary,
          rawContent: resolvedRawContent,
          courseCode: resolvedCourseCode,
          tags: resolvedTags,
        });
      }
    }

    return removed;
  }

  countNonDemoItemsBySource(source: SourceType): number {
    const row = this.dbManager.db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM academic_items WHERE source = ? AND is_demo = 0',
      )
      .get(source);
    return Number(row?.cnt ?? 0);
  }

  countItems(): number {
    const row = this.dbManager.db
      .prepare('SELECT COUNT(*) AS cnt FROM academic_items')
      .get();
    return Number(row?.cnt ?? 0);
  }
}
