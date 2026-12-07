import type { FbAuthorRole } from '../../shared/types';
import { stripVietnameseAccents } from '../storage/VietnameseSearchNormalizer';

export interface FbClassificationInput {
  title: string;
  content: string;
  author?: string;
  authorRole?: FbAuthorRole;
  isPinnedOrFeatured?: boolean;
  isManualPin?: boolean;
  trustedAuthors?: string[];
}

export interface FbClassificationResult {
  intent: 'OFFICIAL_ANNOUNCEMENT' | 'STUDENT_QA' | 'IRRELEVANT';
  score: number;
  reason: string;
}

const HEADER_TAG_REGEX =
  /^\s*(\[(?:thong bao|tb|ctsv|doan[\s\-]+hoi|khoa cntt|fit|hoc vu|chuyen de|nhac nho|tuyen ctv|lich thi|hoc phi)[^\]]*\]|thong bao\b|ban to chuc\b)/i;

const STRUCTURED_LABELS = [
  'thoi gian:',
  'dia diem:',
  'doi tuong:',
  'hinh thuc:',
  'han dang ky:',
  'han chot:',
  'link dang ky:',
  'quyen loi:',
  'luu y:',
];

const OFFICIAL_URL_REGEX =
  /(hcmus\.edu\.vn|hcmus\.drl\.vn|forms\.gle|docs\.google\.com\/forms|forms\.office\.com)/i;

const DIRECTIVE_PHRASE_REGEX =
  /(tran trong thong bao|thong bao den sinh vien|de nghi sinh vien|than gui cac ban sinh vien|phong cong tac sinh vien|ban to chuc (?:tran trong|xin|thong bao)|cac ban sinh vien luu y)/i;

const QA_STARTER_REGEX =
  /(cho em hoi|cho minh hoi|cho tui hoi|cho e hoi|moi nguoi oi|mn oi|anh chi oi|ac oi|co ai biet|ai biet .* khong|xin review|xin kinh nghiem|cuu em|tim nhom|xin slot|pass lai|nhuong lai|nhat duoc|lam roi|roi the|ai co file|co ban nao)/i;

const QA_ENDING_REGEX =
  /(\bvay a\??|\bkhong a\??|\bkhong mn\??|\bchua a\??|\bnhi\??|\bsao a\??|\?\s*$)/i;

const SPAM_REGEX =
  /(khuyen mai|giam gia|shopee|lazada|tuyen dung sale|voucher|quang cao|ban acc|cho thue phong tro)/i;

/**
 * 4-Layer classifier distinguishing official announcements (even from personal accounts)
 * from student Q&A / lost-and-found / course review posts in HCMUS Facebook Groups.
 */
export function evaluateFbGroupPost(
  input: FbClassificationInput,
): FbClassificationResult {
  if (input.isManualPin) {
    return {
      intent: 'OFFICIAL_ANNOUNCEMENT',
      score: 100,
      reason: 'Người dùng ghim thủ công',
    };
  }

  const authorNorm = stripVietnameseAccents(input.author ?? '');
  if (
    input.authorRole === 'ANONYMOUS' ||
    /(thanh vien an danh|nguoi tham gia an danh|anonymous)/.test(authorNorm)
  ) {
    return {
      intent: 'STUDENT_QA',
      score: -100,
      reason: 'Bài đăng ẩn danh (hỏi đáp/tâm sự)',
    };
  }

  const combinedRaw = `${input.title}\n${input.content}`;
  const norm = stripVietnameseAccents(combinedRaw);

  if (SPAM_REGEX.test(norm)) {
    return {
      intent: 'IRRELEVANT',
      score: -80,
      reason: 'Quảng cáo / mua bán ngoài lề',
    };
  }

  let score = 0;
  const reasons: string[] = [];

  // Layer 1: Group role / pinned / trusted author
  if (input.authorRole === 'ADMIN' || input.authorRole === 'MODERATOR') {
    score += 35;
    reasons.push(`vai trò ${input.authorRole}`);
  }
  if (input.isPinnedOrFeatured) {
    score += 30;
    reasons.push('bài đáng chú ý');
  }
  if (
    input.trustedAuthors?.some((ta) => {
      const t = stripVietnameseAccents(ta.trim());
      return t.length > 0 && authorNorm.includes(t);
    })
  ) {
    score += 35;
    reasons.push('người đăng tin cậy');
  }

  // Layer 2: Official announcement structure & links
  if (HEADER_TAG_REGEX.test(norm)) {
    score += 30;
    reasons.push('tiêu đề chuẩn thông báo');
  }

  let labelHits = 0;
  for (const lbl of STRUCTURED_LABELS) {
    if (norm.includes(lbl)) labelHits++;
  }
  if (labelHits > 0) {
    score += Math.min(36, labelHits * 12);
    reasons.push(`${labelHits} trường thông tin`);
  }

  const hasOfficialUrl = OFFICIAL_URL_REGEX.test(combinedRaw);
  if (hasOfficialUrl) {
    score += 28;
    reasons.push('link biểu mẫu / trường');
  }

  if (DIRECTIVE_PHRASE_REGEX.test(norm)) {
    score += 22;
    reasons.push('văn phong thông báo');
  }

  // Layer 3: Student Q&A patterns
  const hasQaStarter = QA_STARTER_REGEX.test(norm);
  if (hasQaStarter) {
    score -= 48;
    reasons.push('mẫu câu hỏi đáp sinh viên');
  }

  const questionMarks = (combinedRaw.match(/\?/g) ?? []).length;
  const hasQaEnding = QA_ENDING_REGEX.test(norm);
  if (!hasOfficialUrl && labelHits === 0 && (hasQaEnding || questionMarks >= 1)) {
    score -= 25;
    reasons.push('câu hỏi ngắn');
  }

  // Layer 4: Final verdict
  if (hasQaStarter && score < 25) {
    return {
      intent: 'STUDENT_QA',
      score,
      reason: reasons.join(', ') || 'Bài hỏi đáp sinh viên',
    };
  }

  if (score >= 18) {
    return {
      intent: 'OFFICIAL_ANNOUNCEMENT',
      score,
      reason: reasons.join(', '),
    };
  }

  return {
    intent: 'STUDENT_QA',
    score,
    reason: reasons.join(', ') || 'Không đủ dấu hiệu thông báo chính thức',
  };
}
