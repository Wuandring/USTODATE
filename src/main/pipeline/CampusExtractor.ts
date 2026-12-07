import { isValidCalendarDate } from '../../shared/date-utils';
import { CAMPUS_KEYWORDS } from '../../shared/hcmus-constants';
import type { CampusCode } from '../../shared/types';
import { stripVietnameseAccents } from '../storage/VietnameseSearchNormalizer';

export function detectHcmusCampus(
  text: string,
  locationHint?: string,
): { campus: CampusCode; locationText?: string } {
  const combined = `${locationHint ?? ''} ${text}`;
  const normalized = stripVietnameseAccents(combined);

  const hasCs1 = CAMPUS_KEYWORDS.CS1.some((kw) => normalized.includes(kw));
  const hasCs2 = CAMPUS_KEYWORDS.CS2.some((kw) => normalized.includes(kw));
  const hasOnline = CAMPUS_KEYWORDS.ONLINE.some((kw) => normalized.includes(kw));

  if (hasCs2 && !hasCs1) {
    return {
      campus: 'CS2',
      locationText: locationHint ?? extractLocationSnippet(combined, 'CS2'),
    };
  }
  if (hasCs1 && !hasCs2) {
    return {
      campus: 'CS1',
      locationText: locationHint ?? extractLocationSnippet(combined, 'CS1'),
    };
  }
  if (hasOnline && !hasCs1 && !hasCs2) {
    return {
      campus: 'ONLINE',
      locationText: locationHint ?? 'Trực tuyến (Online)',
    };
  }
  if (hasCs1 && hasCs2) {
    if (locationHint) {
      const hintNorm = stripVietnameseAccents(locationHint);
      if (CAMPUS_KEYWORDS.CS1.some((kw) => hintNorm.includes(kw))) {
        return { campus: 'CS1', locationText: locationHint };
      }
      if (CAMPUS_KEYWORDS.CS2.some((kw) => hintNorm.includes(kw))) {
        return { campus: 'CS2', locationText: locationHint };
      }
    }
    return { campus: 'CS2', locationText: locationHint ?? 'CS1 / CS2 (xem chi tiết)' };
  }

  if (/\b(?:p\.|phòng|phong)\s*[efg]\d{2,3}/i.test(combined)) {
    return { campus: 'CS2', locationText: locationHint ?? extractRoomCode(combined) };
  }
  if (/\b(?:p\.|phòng|phong)\s*[ibc]\d{2,3}/i.test(combined)) {
    return { campus: 'CS1', locationText: locationHint ?? extractRoomCode(combined) };
  }

  return { campus: 'UNKNOWN', locationText: locationHint };
}

function extractRoomCode(text: string): string | undefined {
  const m = text.match(/(?:phòng|p\.)\s*[a-z0-9.-]+/i);
  return m ? m[0].trim() : undefined;
}

function extractLocationSnippet(text: string, fallback: string): string {
  const match = text.match(
    /(?:địa điểm|tại|phòng|hội trường|cơ sở)\s*[:\-]?\s*([^\n.;]{4,60})/i,
  );
  if (match) return match[1].trim();
  return fallback === 'CS1' ? 'CS1 (227 Nguyễn Văn Cừ, Q.5)' : 'CS2 (Linh Trung, Thủ Đức)';
}

export function extractRegistrationUrl(text: string): string | undefined {
  const urls = text.match(/https?:\/\/[^\s<>"')\]]+/gi) ?? [];
  const priorityPatterns = [
    'forms.gle',
    'docs.google.com/forms',
    'forms.office.com',
    'hcmus.drl.vn',
    'bit.ly',
    'tinyurl.com',
    'register',
    'dangky',
    'dang-ky',
  ];
  for (const pat of priorityPatterns) {
    const found = urls.find((u) => u.toLowerCase().includes(pat));
    if (found) return found.replace(/[.,;!?]+$/, '');
  }
  return undefined;
}

export interface DateExtractOptions {
  defaultHour?: number;
  defaultMinute?: number;
  preferEndOfRange?: boolean;
}

function parseTimePair(rawBeforeOrAfter: string): { hour: number; min: number } | null {
  const m = rawBeforeOrAfter.match(/\b(\d{1,2})\s*[:hg]\s*(\d{2})?\b/i);
  if (!m) return null;
  const hour = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (hour >= 0 && hour <= 23 && min >= 0 && min <= 59) {
    return { hour, min };
  }
  return null;
}

function normalizeVietnameseDatePhrases(text: string): string {
  // Strip score/ratio patterns, academic year ranges, and article publish-date metadata
  return text
    .replace(/\b\d{1,2}\s*\/\s*10\s*(?:điểm|đ|diem)?\b/gi, ' ')
    .replace(/\b24\s*\/\s*7\b/g, ' ')
    .replace(/\b\d{1,2}\s*\/\s*\d{1,2}\s*(?:tín\s*chỉ|tc|buổi|tiết|slot|bạn|người)\b/gi, ' ')
    .replace(/\b20\d{2}\s*[-–]\s*20\d{2}\b/g, ' ')
    .replace(
      /(?:ngày\s*đăng|đăng\s*ngày|cập\s*nhật(?:\s*lúc|\s*ngày)?)\s*[:\-]?\s*\d{1,2}[\/\-]\d{1,2}(?:[\/\-]20\d{2})?/gi,
      ' ',
    )
    .replace(
      /(?:ngày\s*)?(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(20\d{2})/gi,
      '$1/$2/$3',
    )
    .replace(/(?:ngày\s*)?(\d{1,2})\s+tháng\s+(\d{1,2})\b/gi, 'ngày $1/$2');
}

function buildIsoFromParts(
  year: number,
  month: number,
  day: number,
  hour: number,
  min: number,
): string | undefined {
  if (!isValidCalendarDate(year, month, day)) return undefined;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}:00+07:00`;
}

export function extractVietnameseDateIso(
  text: string,
  referenceDate = new Date(),
  opts: DateExtractOptions = {},
): string | undefined {
  const sanitized = normalizeVietnameseDatePhrases(text);

  // Check if there is a range ("từ 01/12 đến 15/12/2026" or "01/12 - 15/12/2026")
  // and if caller prefers the end/deadline date, isolate the end segment first.
  let targetText = sanitized;
  if (opts.preferEndOfRange) {
    const rangeEnd = sanitized.match(
      /(?:từ\s*(?:ngày)?\s*\d{1,2}[\/\-]\d{1,2}(?:[\/\-]20\d{2})?|\d{1,2}[\/\-]\d{1,2}(?:[\/\-]20\d{2})?)\s*(?:đến(?:\s*hết)?|tới(?:\s*hết)?|[-–])\s*(?:ngày\s*)?(.+)/i,
    );
    if (rangeEnd?.[1]) {
      const endAttempt = extractVietnameseDateIso(rangeEnd[1], referenceDate, {
        ...opts,
        preferEndOfRange: false,
      });
      if (endAttempt) return endAttempt;
    }
  }

  // 1. Full date: dd/mm/yyyy or dd-mm-yyyy with time EITHER before or after date
  const fullRegex =
    /(?:(\d{1,2}\s*[:hg]\s*(?:\d{2})?)\s*(?:ngày|,|-|hôm)?\s*)?(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})(?:\s*(?:lúc|từ|trước|đến|,|-)?\s*(\d{1,2}\s*[:hg]\s*(?:\d{2})?))?/gi;

  for (const fullMatch of targetText.matchAll(fullRegex)) {
    const day = Number(fullMatch[2]);
    const month = Number(fullMatch[3]);
    const year = Number(fullMatch[4]);
    if (!isValidCalendarDate(year, month, day)) continue;

    const timeAfter = fullMatch[5] ? parseTimePair(fullMatch[5]) : null;
    const timeBefore = fullMatch[1] ? parseTimePair(fullMatch[1]) : null;
    const resolvedTime = timeAfter ?? timeBefore;
    const hour = resolvedTime?.hour ?? opts.defaultHour ?? 8;
    const min = resolvedTime?.min ?? opts.defaultMinute ?? 0;

    return buildIsoFromParts(year, month, day, hour, min);
  }

  // 2. Short date dd/mm without year — require explicit Vietnamese date/time cue
  const shortRegex =
    /(?:(?:ngày|hạn(?:\s*chót|\s*đăng\s*ký|\s*nộp|\s*cuối)?|trước|chậm\s*nhất|đến(?:\s*hết)?|tới|vào|lúc|từ|mở|đóng|thứ\s*[2-7]|cn|\d{1,2}\s*[:hg]\s*(?:\d{2})?)\s*[:\-]?\s*)+(?:(\d{1,2}\s*[:hg]\s*(?:\d{2})?)\s*(?:ngày|,|-)?\s*)?(\d{1,2})\/(\d{1,2})(?!\d)(?:\s*(?:lúc|trước|đến|,|-)?\s*(\d{1,2}\s*[:hg]\s*(?:\d{2})?))?/gi;

  for (const shortMatch of targetText.matchAll(shortRegex)) {
    const day = Number(shortMatch[2]);
    const month = Number(shortMatch[3]);
    let year = referenceDate.getFullYear();
    if (!isValidCalendarDate(year, month, day)) continue;

    const fullPrefixTime = parseTimePair(shortMatch[0].split(`${day}/${month}`)[0] ?? '');
    const timeAfter = shortMatch[4] ? parseTimePair(shortMatch[4]) : null;
    const timeBefore = shortMatch[1] ? parseTimePair(shortMatch[1]) : fullPrefixTime;
    const resolvedTime = timeAfter ?? timeBefore;
    const hour = resolvedTime?.hour ?? opts.defaultHour ?? 8;
    const min = resolvedTime?.min ?? opts.defaultMinute ?? 30;

    // Cross-year rollover: e.g. "05/01" parsed in December -> next year
    const candidateMs = Date.UTC(year, month - 1, day);
    const refMs = Date.UTC(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate(),
    );
    if (refMs - candidateMs > 120 * 86_400_000) {
      year += 1;
    }
    return buildIsoFromParts(year, month, day, hour, min);
  }

  return undefined;
}

/**
 * Extracts separate registration/submission deadline and physical event date
 * when an announcement includes both (e.g. "Hạn đăng ký 08/12, diễn ra 09/12").
 */
export function extractEventAndDeadlineDates(
  text: string,
  referenceDate = new Date(),
): { eventStartAt?: string; deadlineAt?: string } {
  const deadlineClause = text.match(
    /(?:hạn\s*(?:đăng\s*ký|đk|nộp|chót|cuối|đóng\s*form)|đóng\s*form|deadline|chậm\s*nhất|trước\s*(?:\d{1,2}\s*[:hg]|ngày)|đến\s*hết(?:\s*ngày)?)[^\n.;]{0,90}/i,
  )?.[0];
  const eventClause = text.match(
    /(?:diễn\s*ra|tổ\s*chức|khai\s*mạc|thời\s*gian\s*(?:tổ\s*chức|học\s*bù|thi)|bắt\s*đầu\s*(?:lúc|vào)|vào\s*lúc)[^\n.;]{0,90}/i,
  )?.[0];

  const deadlineAt = deadlineClause
    ? extractVietnameseDateIso(deadlineClause, referenceDate, {
        defaultHour: 23,
        defaultMinute: 59,
        preferEndOfRange: true,
      })
    : undefined;
  const eventStartAt = eventClause
    ? extractVietnameseDateIso(eventClause, referenceDate, {
        defaultHour: 8,
        defaultMinute: 0,
        preferEndOfRange: false,
      })
    : undefined;

  if (deadlineAt || eventStartAt) {
    return { deadlineAt, eventStartAt };
  }

  const looksLikeDeadline =
    /(?:hạn|deadline|nộp\s*bài|nộp\s*minh\s*chứng|đóng\s*học\s*phí|đăng\s*ký|chậm\s*nhất|trước\s*\d)/i.test(
      text,
    );
  if (looksLikeDeadline) {
    const dl = extractVietnameseDateIso(text, referenceDate, {
      defaultHour: 23,
      defaultMinute: 59,
      preferEndOfRange: true,
    });
    return dl ? { deadlineAt: dl } : {};
  }

  const single = extractVietnameseDateIso(text, referenceDate, {
    defaultHour: 8,
    defaultMinute: 30,
  });
  return single ? { eventStartAt: single } : {};
}
