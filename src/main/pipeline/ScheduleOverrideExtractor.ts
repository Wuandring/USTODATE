import { HCMUS_PERIOD_SCHEDULE } from '../../shared/hcmus-constants';
import type {
  ScheduleOverrideItem,
  ScheduleOverrideType,
  UnifiedAcademicItem,
  WeeklyClassSession,
} from '../../shared/types';
import { stripVietnameseAccents } from '../storage/VietnameseSearchNormalizer';
import { detectHcmusCampus, extractVietnameseDateIso } from './CampusExtractor';

function matchCourseFromClasses(
  text: string,
  explicitCourseCode: string | undefined,
  classes: WeeklyClassSession[],
): { courseCode: string; courseName?: string } | null {
  if (explicitCourseCode) {
    const found = classes.find(
      (c) => c.courseCode.toUpperCase() === explicitCourseCode.toUpperCase(),
    );
    return {
      courseCode: explicitCourseCode.toUpperCase(),
      courseName: found?.courseName,
    };
  }

  const codeMatch = text.match(/\b([A-Z]{2,4}\d{4,6}[A-Z]?)\b/i);
  if (codeMatch) {
    const code = codeMatch[1].toUpperCase();
    const found = classes.find((c) => c.courseCode.toUpperCase() === code);
    return { courseCode: code, courseName: found?.courseName };
  }

  const normText = stripVietnameseAccents(text);
  for (const cls of classes) {
    const normName = stripVietnameseAccents(cls.courseName);
    if (normName.length >= 6 && normText.includes(normName)) {
      return { courseCode: cls.courseCode, courseName: cls.courseName };
    }
  }
  return null;
}

function extractNewRoom(text: string): string | undefined {
  const m = text.match(
    /(?:sang\s*phòng|chuyển\s*(?:sang|qua|đến)?\s*phòng|đổi\s*(?:sang)?\s*phòng|tại\s*phòng|phòng\s*mới\s*[:\-]?|p\.)\s*([A-Za-z]{1,2}\d{2,3}[A-Za-z]?)/i,
  );
  if (m) return m[1].toUpperCase();
  const fallback = text.match(/\b([B-I]\d{2,3}[A-Z]?)\b/);
  return fallback ? fallback[1].toUpperCase() : undefined;
}

function extractPeriods(text: string): {
  startPeriod?: number;
  endPeriod?: number;
  startTime?: string;
  endTime?: string;
} {
  const m = text.match(/tiết\s*(\d{1,2})\s*[-–đến>]*\s*(\d{1,2})?/i);
  if (m) {
    const startPeriod = Number(m[1]);
    const endPeriod = m[2] ? Number(m[2]) : startPeriod + 2;
    return {
      startPeriod,
      endPeriod,
      startTime: HCMUS_PERIOD_SCHEDULE[startPeriod]?.start,
      endTime: HCMUS_PERIOD_SCHEDULE[endPeriod]?.end,
    };
  }
  const timeMatch = text.match(/\b(\d{1,2})[:h](\d{2})\b/i);
  if (timeMatch) {
    const startTime = `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`;
    return { startTime };
  }
  return {};
}

/**
 * Automatically turns sudden lecturer / faculty announcements
 * (đổi phòng, báo nghỉ, học bù, chuyển sang online) into structured ScheduleOverrideItems
 * that update the calendar cell and recalculate CS1 <-> CS2 conflicts.
 */
export function extractScheduleOverride(
  item: Pick<
    UnifiedAcademicItem,
    'id' | 'title' | 'rawContent' | 'courseCode' | 'eventStartAt' | 'publishedAt' | 'campus'
  >,
  enrolledClasses: WeeklyClassSession[],
): Omit<ScheduleOverrideItem, 'id'> | null {
  const combined = `${item.title}\n${item.rawContent}`;
  const norm = stripVietnameseAccents(combined);

  let overrideType: ScheduleOverrideType | null = null;
  if (/(nghi hoc|bao nghi|tam ngung|huy buoi|khong hoc)/.test(norm)) {
    overrideType = 'CANCELLED';
  } else if (/(hoc bu|day bu|lich bu|buoi bu)/.test(norm)) {
    overrideType = 'MAKEUP_CLASS';
  } else if (/(chuyen sang online|hoc online|hoc truc tuyen|day truc tuyen)/.test(norm)) {
    overrideType = 'ONLINE_SWITCH';
  } else if (/(doi phong|chuyen phong|chuyen sang phong|doi sang phong|thay doi phong)/.test(norm)) {
    overrideType = 'ROOM_CHANGE';
  }

  if (!overrideType) return null;

  const matchedCourse = matchCourseFromClasses(
    combined,
    item.courseCode,
    enrolledClasses,
  );
  if (!matchedCourse) return null;

  const targetIso =
    item.eventStartAt ??
    extractVietnameseDateIso(combined, new Date(item.publishedAt)) ??
    item.publishedAt;
  const targetDate = targetIso.slice(0, 10);

  const newRoom =
    overrideType === 'ONLINE_SWITCH' ? 'Online' : extractNewRoom(combined);
  const detectedCampus =
    overrideType === 'ONLINE_SWITCH'
      ? 'ONLINE'
      : detectHcmusCampus(
          `${newRoom ? `phòng ${newRoom}` : ''} ${combined}`,
        ).campus;

  const periods = extractPeriods(combined);

  return {
    courseCode: matchedCourse.courseCode,
    courseName: matchedCourse.courseName,
    targetDate,
    overrideType,
    newRoom,
    newCampus: detectedCampus !== 'UNKNOWN' ? detectedCampus : item.campus,
    startPeriod: periods.startPeriod,
    endPeriod: periods.endPeriod,
    startTime: periods.startTime,
    endTime: periods.endTime,
    note: item.title,
    sourceItemId: item.id,
  };
}
