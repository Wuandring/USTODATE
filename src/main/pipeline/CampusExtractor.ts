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
  // If both CS1 and CS2 appear, prioritize whichever appears in locationHint or earlier in text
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

  // Room-code heuristics for HCMUS: E101/F203/G102 -> CS2; I301/C21/B11 -> CS1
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

export function extractVietnameseDateIso(
  text: string,
  referenceDate = new Date(),
): string | undefined {
  // Strip score/ratio patterns (e.g. "8/10 điểm", "24/7", "2/4 tín chỉ") before matching dates
  const sanitized = text
    .replace(/\b\d{1,2}\s*\/\s*10\s*(?:điểm|đ|diem)?\b/gi, ' ')
    .replace(/\b24\s*\/\s*7\b/g, ' ')
    .replace(/\b\d{1,2}\s*\/\s*\d{1,2}\s*(?:tín\s*chỉ|tc|buổi|tiết|slot|bạn|người)\b/gi, ' ');

  // Match dd/mm/yyyy or dd-mm-yyyy with optional time HH:mm or HHhMM
  const fullMatch = sanitized.match(
    /(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})(?:\s*(?:lúc|từ|,|-)?\s*(\d{1,2})[:h](\d{2}))?/i,
  );
  if (fullMatch) {
    const day = Number(fullMatch[1]);
    const month = Number(fullMatch[2]);
    const year = Number(fullMatch[3]);
    const hour = fullMatch[4] ? Number(fullMatch[4]) : 8;
    const min = fullMatch[5] ? Number(fullMatch[5]) : 0;
    if (isValidCalendarDate(year, month, day) && hour >= 0 && hour <= 23 && min >= 0 && min <= 59) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}:00+07:00`;
    }
  }

  // Match dd/mm without year — require explicit date cue to avoid false positives
  const shortMatch = sanitized.match(
    /(?:ngày|hạn(?:\s*chót|\s*đăng\s*ký|\s*nộp)?|trước|đến|tới|vào|lúc|từ|mở|đóng|thứ\s*[2-7]|cn)\s*[:\-]?\s*(\d{1,2})\/(\d{1,2})(?!\d)(?:\s*(?:lúc|,|-)?\s*(\d{1,2})[:h](\d{2}))?/i,
  );
  if (shortMatch) {
    const day = Number(shortMatch[1]);
    const month = Number(shortMatch[2]);
    let year = referenceDate.getFullYear();
    const hour = shortMatch[3] ? Number(shortMatch[3]) : 8;
    const min = shortMatch[4] ? Number(shortMatch[4]) : 30;

    // Cross-year rollover: e.g. "05/01" parsed in December -> next year
    if (isValidCalendarDate(year, month, day)) {
      const candidateMs = Date.UTC(year, month - 1, day);
      const refMs = Date.UTC(
        referenceDate.getFullYear(),
        referenceDate.getMonth(),
        referenceDate.getDate(),
      );
      if (refMs - candidateMs > 120 * 86_400_000) {
        year += 1;
      }
      if (isValidCalendarDate(year, month, day)) {
        return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}:00+07:00`;
      }
    }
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
  const deadlineSentence = text.match(
    /(?:hạn\s*(?:đăng\s*ký|đk|nộp|chót|cuối|đóng\s*form)|đóng\s*form|deadline|trước\s*ngày)[^\n.;]{0,70}/i,
  )?.[0];
  const eventSentence = text.match(
    /(?:diễn\s*ra|tổ\s*chức|khai\s*mạc|thời\s*gian\s*(?:tổ\s*chức|học\s*bù|thi)?|vào\s*lúc|bắt\s*đầu)[^\n.;]{0,70}/i,
  )?.[0];

  const deadlineAt = deadlineSentence
    ? extractVietnameseDateIso(deadlineSentence, referenceDate)
    : undefined;
  const eventStartAt = eventSentence
    ? extractVietnameseDateIso(eventSentence, referenceDate)
    : undefined;

  if (deadlineAt || eventStartAt) {
    return { deadlineAt, eventStartAt };
  }

  const single = extractVietnameseDateIso(text, referenceDate);
  return { eventStartAt: single };
}
