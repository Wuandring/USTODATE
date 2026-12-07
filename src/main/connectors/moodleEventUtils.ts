import type { RawAcademicItem } from '../../shared/types';
import type { MoodleSourceType } from './HcmusMoodleAdapter';

export interface MoodleEventTimingInput {
  timesort?: number;
  timestart?: number;
  timeduration?: number;
  eventtype?: string;
  name?: string;
}

const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/**
 * Decodes HTML entities commonly returned inside Moodle JSON, HTML, and .ics feeds
 * (such as `=&gt;`, `&amp;`, `&#039;`, or double-encoded `&amp;gt;`).
 */
export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  let out = input;
  for (let pass = 0; pass < 2 && out.includes('&'); pass++) {
    const next = out.replace(
      /&(amp|lt|gt|quot|apos|nbsp|#(\d+)|#x([0-9a-fA-F]+));/gi,
      (full, entity: string, dec?: string, hex?: string) => {
        if (dec) {
          const cp = Number.parseInt(dec, 10);
          return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff
            ? String.fromCodePoint(cp)
            : full;
        }
        if (hex) {
          const cp = Number.parseInt(hex, 16);
          return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff
            ? String.fromCodePoint(cp)
            : full;
        }
        return NAMED_HTML_ENTITIES[entity.toLowerCase()] ?? full;
      },
    );
    if (next === out) break;
    out = next;
  }
  return out.replace(/\u00a0/g, ' ');
}

/**
 * Strips HTML tags first, then decodes HTML entities and collapses whitespace.
 */
export function stripHtmlAndDecode(html: string): string {
  if (!html) return '';
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strips Moodle's localized trailing action suffixes so events from
 * mod_assign_get_assignments ("Lab 03"), calendar ("Lab 03 is due"), and
 * iCal ("Lab 03 tới hạn") normalize to the exact same canonical title.
 */
export function cleanMoodleTitle(rawTitle: string): string {
  return decodeHtmlEntities(rawTitle)
    .replace(/^\[[^\]]+\]\s*/, '')
    .replace(
      /\s*(?:[-–—]\s*)?(?:is due|closes|closed|opened|opens|should be completed|tới hạn|đến hạn|hết hạn|đóng lại|đóng|kết thúc|cần hoàn thành)\s*$/iu,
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

export function inferMoodleSourceFromUrl(
  urlOrHint?: string,
  fallback: MoodleSourceType = 'HCMUS_MOODLE',
): MoodleSourceType {
  const lower = (urlOrHint ?? '').toLowerCase();
  if (lower.includes('fit.hcmus.edu.vn')) return 'FIT_MOODLE';
  if (lower.includes('courses.hcmus.edu.vn')) return 'HCMUS_MOODLE';
  return fallback;
}

export function extractMoodleModuleKey(url?: string): string | undefined {
  if (!url) return undefined;
  const m = url.match(/\/mod\/([a-z0-9_]+)\/view\.php\?(?:[^#]*&)?id=(\d+)/i);
  if (!m) return undefined;
  return `${m[1].toLowerCase()}:${m[2]}`;
}

export function extractUrlHost(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return undefined;
  }
}

function extractCourseCodeTokens(courseCode: string): string[] {
  const tokens: string[] = [];
  const regex = /(?:^|[^A-Z0-9])([A-Z]{2,4}\d{4,6}[A-Z]?)(?=$|[^A-Z0-9])/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(courseCode)) !== null) {
    const tok = match[1];
    if (/^(?:CNTN|CLC|CTTT|VP|CQ)\d{4}$/.test(tok)) continue;
    tokens.push(tok);
  }
  return tokens;
}

export function areSameMoodleCourse(
  a?: string,
  b?: string,
  cleanTitleLength = 0,
): boolean {
  const normA = decodeHtmlEntities(a ?? '').trim().toUpperCase();
  const normB = decodeHtmlEntities(b ?? '').trim().toUpperCase();
  if (normA === normB) return true;

  if (normA && normB) {
    const tokensA = extractCourseCodeTokens(normA);
    const tokensB = extractCourseCodeTokens(normB);
    if (tokensA.length > 0 && tokensB.length > 0) {
      return tokensA.some((t) => tokensB.includes(t));
    }
    return false;
  }

  return cleanTitleLength >= 20;
}

export function isEquivalentMoodleItem(
  a: { title: string; courseCode?: string; sourceUrl?: string },
  b: { title: string; courseCode?: string; sourceUrl?: string },
): boolean {
  const modA = extractMoodleModuleKey(a.sourceUrl);
  const modB = extractMoodleModuleKey(b.sourceUrl);
  const hostA = extractUrlHost(a.sourceUrl);
  const hostB = extractUrlHost(b.sourceUrl);

  if (modA && modB && (!hostA || !hostB || hostA === hostB)) {
    return modA === modB;
  }

  const titleA = cleanMoodleTitle(a.title).toLowerCase();
  const titleB = cleanMoodleTitle(b.title).toLowerCase();
  if (!titleA || titleA !== titleB) return false;
  return areSameMoodleCourse(a.courseCode, b.courseCode, titleA.length);
}

export function isRedundantMoodleSummary(
  title: string,
  summaryOrRaw?: string,
): boolean {
  const trimmed = decodeHtmlEntities(summaryOrRaw ?? '').trim();
  if (!trimmed) return true;
  return (
    cleanMoodleTitle(trimmed).toLowerCase() ===
    cleanMoodleTitle(title).toLowerCase()
  );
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
  const modKey = extractMoodleModuleKey(params.url);
  if (modKey) {
    const [mod, cmid] = modKey.split(':');
    return `${prefix}-cm-${mod}-${cmid}`;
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

export function normalizeMoodleSourceTags(
  tags: string[] | undefined,
  source: MoodleSourceType,
  courseCode?: string,
): string[] {
  const primaryTag = source === 'FIT_MOODLE' ? 'Moodle Khoa CNTT' : 'Moodle Trường';
  const filtered = (tags ?? [])
    .map((t) => decodeHtmlEntities(t).trim())
    .filter(
      (t) =>
        t.length > 0 &&
        t !== 'Moodle' &&
        t !== 'Moodle Trường' &&
        t !== 'Moodle Khoa CNTT',
    );
  const out = new Set<string>([primaryTag]);
  if (courseCode?.trim()) {
    out.add(decodeHtmlEntities(courseCode).trim());
  }
  for (const t of filtered) {
    out.add(t);
  }
  return Array.from(out).slice(0, 5);
}

/**
 * Merges equivalent Moodle items within the same sync batch (e.g. .ics + REST + extension).
 */
export function dedupMoodleRawItems(items: RawAcademicItem[]): RawAcademicItem[] {
  const merged: RawAcademicItem[] = [];

  for (const incoming of items) {
    const idx = merged.findIndex((m) => isEquivalentMoodleItem(m, incoming));
    if (idx === -1) {
      merged.push(incoming);
      continue;
    }

    const cur = merged[idx];
    const resolvedSource: MoodleSourceType =
      cur.source === 'FIT_MOODLE' ||
      incoming.source === 'FIT_MOODLE' ||
      cur.sourceUrl?.toLowerCase().includes('fit.hcmus.edu.vn') ||
      incoming.sourceUrl?.toLowerCase().includes('fit.hcmus.edu.vn')
        ? 'FIT_MOODLE'
        : 'HCMUS_MOODLE';

    const curHasMod = Boolean(extractMoodleModuleKey(cur.sourceUrl));
    const incHasMod = Boolean(extractMoodleModuleKey(incoming.sourceUrl));
    const sourceUrl = incHasMod
      ? incoming.sourceUrl
      : curHasMod
        ? cur.sourceUrl
        : incoming.sourceUrl || cur.sourceUrl;

    const curCourse = decodeHtmlEntities(cur.courseCode ?? '').trim();
    const incCourse = decodeHtmlEntities(incoming.courseCode ?? '').trim();
    const courseCode =
      (incCourse.length >= curCourse.length ? incCourse : curCourse) || undefined;

    const preferredRawTitle =
      cleanMoodleTitle(incoming.title) || cleanMoodleTitle(cur.title);
    const title =
      courseCode &&
      !preferredRawTitle.toUpperCase().includes(courseCode.toUpperCase())
        ? `[${courseCode}] ${preferredRawTitle}`
        : preferredRawTitle;

    const curRedundant = isRedundantMoodleSummary(title, cur.rawContent);
    const incRedundant = isRedundantMoodleSummary(title, incoming.rawContent);
    const rawContent =
      curRedundant && !incRedundant
        ? incoming.rawContent
        : !curRedundant && incRedundant
          ? cur.rawContent
          : incoming.rawContent.length > cur.rawContent.length
            ? incoming.rawContent
            : cur.rawContent;

    const externalId = incHasMod
      ? buildCanonicalMoodleExternalId({
          source: resolvedSource,
          url: incoming.sourceUrl,
          courseCode,
          cleanTitle: preferredRawTitle,
          fallbackId: incoming.externalId,
        })
      : curHasMod
        ? buildCanonicalMoodleExternalId({
            source: resolvedSource,
            url: cur.sourceUrl,
            courseCode,
            cleanTitle: preferredRawTitle,
            fallbackId: cur.externalId,
          })
        : buildCanonicalMoodleExternalId({
            source: resolvedSource,
            url: sourceUrl,
            courseCode,
            cleanTitle: preferredRawTitle,
            fallbackId: incoming.externalId,
          });

    merged[idx] = {
      ...cur,
      ...incoming,
      externalId,
      source: resolvedSource,
      title,
      rawContent: decodeHtmlEntities(rawContent),
      courseCode,
      sourceUrl,
      deadlineAt: incoming.deadlineAt ?? cur.deadlineAt,
      publishedAt: cur.publishedAt || incoming.publishedAt,
      tags: normalizeMoodleSourceTags(
        [...(cur.tags ?? []), ...(incoming.tags ?? [])],
        resolvedSource,
        courseCode,
      ),
    };
  }

  return merged;
}
