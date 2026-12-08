import { toVietnamDateKey } from '../../shared/date-utils';
import type {
  ExamScheduleItem,
  UnifiedAcademicItem,
  WeeklyClassSession,
} from '../../shared/types';

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatUtcIcsDateTime(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${day}T${hh}${mm}${ss}Z`;
}

function parseVnLocalToDate(dateStr: string, timeStr = '07:30'): Date | null {
  const cleanTime = /^\d{1,2}:\d{2}$/.test(timeStr.trim())
    ? timeStr.trim().padStart(5, '0')
    : '07:30';
  const parsed = new Date(`${dateStr}T${cleanTime}:00+07:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function nextWeekdayDateStr(
  dayOfWeek1to7: number,
  anchor = new Date(),
): string {
  const anchorKey = toVietnamDateKey(anchor.toISOString());
  const base = new Date(`${anchorKey}T00:00:00Z`);
  const currentIsoDow = base.getUTCDay() === 0 ? 7 : base.getUTCDay();
  const delta = (dayOfWeek1to7 - currentIsoDow + 7) % 7;
  base.setUTCDate(base.getUTCDate() + delta);
  return base.toISOString().slice(0, 10);
}

/**
 * Generates an RFC 5545 iCalendar (.ics) snapshot of active deadlines/events,
 * exam schedules, and weekly recurring classes for Google/Apple Calendar import.
 */
export function buildUstodateIcsCalendar(data: {
  items: UnifiedAcademicItem[];
  exams: ExamScheduleItem[];
  classes: WeeklyClassSession[];
  anchorDate?: Date;
}): { icsText: string; eventCount: number } {
  const anchor = data.anchorDate ?? new Date();
  const stamp = formatUtcIcsDateTime(anchor);
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//USTODATE//HCMUS Student Desk//VI',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:USTODATE HCMUS',
  ];

  let eventCount = 0;

  for (const item of data.items) {
    const targetIso = item.deadlineAt ?? item.eventStartAt;
    if (!targetIso) continue;
    const start = new Date(targetIso);
    if (Number.isNaN(start.getTime())) continue;
    const end = item.eventEndAt ? new Date(item.eventEndAt) : null;
    const endValid =
      end && !Number.isNaN(end.getTime()) && end.getTime() > start.getTime()
        ? end
        : new Date(start.getTime() + 60 * 60_000);

    const loc =
      item.locationText ||
      (item.campus !== 'UNKNOWN' ? item.campus : '');
    const descParts = [item.summary];
    if (item.registrationUrl) descParts.push(`Form/Cong: ${item.registrationUrl}`);
    if (item.sourceUrl) descParts.push(`Nguon: ${item.sourceUrl}`);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:ustodate-item-${item.id}@ustodate.local`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART:${formatUtcIcsDateTime(start)}`);
    lines.push(`DTEND:${formatUtcIcsDateTime(endValid)}`);
    lines.push(`SUMMARY:${escapeIcsText(item.title)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);
    if (loc) lines.push(`LOCATION:${escapeIcsText(loc)}`);
    if (item.sourceUrl) lines.push(`URL:${item.sourceUrl}`);
    lines.push('END:VEVENT');
    eventCount++;
  }

  for (const ex of data.exams) {
    const start = parseVnLocalToDate(ex.examDate, ex.startTime);
    if (!start) continue;
    const durationMin = ex.durationMinutes ?? 90;
    const end = new Date(start.getTime() + durationMin * 60_000);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:ustodate-exam-${ex.id}@ustodate.local`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART:${formatUtcIcsDateTime(start)}`);
    lines.push(`DTEND:${formatUtcIcsDateTime(end)}`);
    lines.push(
      `SUMMARY:${escapeIcsText(`[${ex.examType === 'GIUA_KY' ? 'Giữa kỳ' : 'Cuối kỳ'}] ${ex.courseCode} - ${ex.courseName}`)}`,
    );
    lines.push(`LOCATION:${escapeIcsText(`Phòng ${ex.room} (${ex.campus})`)}`);
    if (ex.notes) lines.push(`DESCRIPTION:${escapeIcsText(ex.notes)}`);
    lines.push('END:VEVENT');
    eventCount++;
  }

  for (const cls of data.classes) {
    const firstDate = nextWeekdayDateStr(cls.dayOfWeek, anchor);
    const start = parseVnLocalToDate(firstDate, cls.startTime);
    const end = parseVnLocalToDate(firstDate, cls.endTime);
    if (!start || !end) continue;
    const safeEnd =
      end.getTime() > start.getTime()
        ? end
        : new Date(start.getTime() + 150 * 60_000);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:ustodate-class-${cls.id}@ustodate.local`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART:${formatUtcIcsDateTime(start)}`);
    lines.push(`DTEND:${formatUtcIcsDateTime(safeEnd)}`);
    lines.push('RRULE:FREQ=WEEKLY;COUNT=15');
    lines.push(
      `SUMMARY:${escapeIcsText(`${cls.courseCode} - ${cls.courseName}`)}`,
    );
    lines.push(`LOCATION:${escapeIcsText(`Phòng ${cls.room} (${cls.campus})`)}`);
    if (cls.lecturer) {
      lines.push(`DESCRIPTION:${escapeIcsText(`Giảng viên: ${cls.lecturer}`)}`);
    }
    lines.push('END:VEVENT');
    eventCount++;
  }

  lines.push('END:VCALENDAR');
  return {
    icsText: `${lines.join('\r\n')}\r\n`,
    eventCount,
  };
}
