import type { MoodleSourceType } from './HcmusMoodleAdapter';

export interface MoodleEventTimingInput {
  timesort?: number;
  timestart?: number;
  timeduration?: number;
  eventtype?: string;
  name?: string;
}

/**
 * Strips Moodle's localized trailing action suffixes so events from
 * mod_assign_get_assignments ("Lab 03"), calendar ("Lab 03 is due"), and
 * iCal ("Lab 03 tới hạn") normalize to the exact same canonical title.
 */
export function cleanMoodleTitle(rawTitle: string): string {
  return rawTitle
    .replace(/^\[[^\]]+\]\s*/, '')
    .replace(
      /\s*(?:-\s*)?(?:is due|closes|opened|opens|should be completed|tới hạn|đến hạn|hết hạn|đóng lại|đóng|kết thúc|cần hoàn thành)\s*$/i,
      '',
    )
    .replace(/\s+/g, ' ')
    .trim();
}

export function isNonDeadlineMoodleEvent(
  eventtype?: string,
  rawName?: string,
): boolean {
  const t = (eventtype ?? '').toLowerCase();
  if (t === 'open' || t === 'gradingdue') return true;
  if (!t && rawName && /\b(?:opens|opened|bắt đầu mở|mở nộp)\s*$/i.test(rawName)) {
    return true;
  }
  return false;
}

/**
 * Resolves the true due/close Unix epoch timestamp (seconds) from a Moodle event.
 * When an event spans an open->close duration window (timestart + timeduration),
 * returns the closing deadline instead of the opening start date.
 */
export function resolveMoodleDeadlineEpochSec(
  ev: MoodleEventTimingInput,
): number | undefined {
  const duration =
    typeof ev.timeduration === 'number' && ev.timeduration > 0
      ? ev.timeduration
      : 0;
  const start =
    typeof ev.timestart === 'number' && ev.timestart > 0 ? ev.timestart : 0;
  const sort =
    typeof ev.timesort === 'number' && ev.timesort > 0 ? ev.timesort : 0;

  if (start > 0 && duration > 0 && (sort === 0 || sort === start)) {
    return start + duration;
  }
  if (sort > 0) return sort;
  if (start > 0) return start + duration;
  return undefined;
}

function slugPart(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

/**
 * Generates a single deterministic externalId across all Moodle endpoints
 * (assignments, calendar action events, upcoming view, .ics, and extension).
 */
export function buildCanonicalMoodleExternalId(params: {
  source: MoodleSourceType;
  url?: string;
  courseCode?: string;
  cleanTitle: string;
  fallbackId: string | number;
}): string {
  const prefix = params.source.toLowerCase();
  const modMatch = params.url?.match(/\/mod\/([a-z0-9_]+)\/view\.php\?id=(\d+)/i);
  if (modMatch) {
    return `${prefix}-cm-${modMatch[1].toLowerCase()}-${modMatch[2]}`;
  }
  const courseSlug = slugPart(params.courseCode ?? '');
  const titleSlug = slugPart(params.cleanTitle);
  if (courseSlug && titleSlug) {
    return `${prefix}-key-${courseSlug}-${titleSlug}`;
  }
  if (titleSlug) {
    return `${prefix}-key-${titleSlug}`;
  }
  return `${prefix}-ev-${params.fallbackId}`;
}
