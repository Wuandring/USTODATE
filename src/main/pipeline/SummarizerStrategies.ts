import { z } from 'zod';
import type {
  CampusCode,
  ItemCategory,
  RawAcademicItem,
} from '../../shared/types';
import { stripVietnameseAccents } from '../storage/VietnameseSearchNormalizer';
import {
  detectHcmusCampus,
  extractEventAndDeadlineDates,
  extractRegistrationUrl,
} from './CampusExtractor';

export interface SummarizationResult {
  summary: string;
  category: ItemCategory;
  campus: CampusCode;
  locationText?: string;
  eventStartAt?: string;
  deadlineAt?: string;
  registrationUrl?: string;
  isImportant: boolean;
  priorityScore: number;
  tags: string[];
  summarizedBy: 'GEMINI' | 'LOCAL_HEURISTIC';
}

export interface SummarizerInput {
  item: RawAcademicItem;
  extractedAttachmentText: string;
}

/**
 * Design Pattern #3b: Strategy Pattern with Automatic Fallback
 */
export interface ISummarizerStrategy {
  readonly name: string;
  summarize(input: SummarizerInput): Promise<SummarizationResult>;
}

const GeminiResponseSchema = z.object({
  summary: z.string().min(5),
  category: z.enum([
    'DRL',
    'CHUYEN_DE',
    'DEADLINE',
    'LICH_THI',
    'LICH_HOC',
    'GIANG_VIEN',
    'HOC_VU',
    'HOC_PHI',
    'OTHER',
  ]),
  campus: z.enum(['CS1', 'CS2', 'ONLINE', 'UNKNOWN']),
  locationText: z.string().nullable().optional(),
  eventStartAt: z.string().nullable().optional(),
  deadlineAt: z.string().nullable().optional(),
  registrationUrl: z.string().nullable().optional(),
  isImportant: z.boolean(),
  priorityScore: z.number().min(0).max(100),
  tags: z.array(z.string()).default([]),
});

export class GeminiFlashStrategy implements ISummarizerStrategy {
  readonly name = 'GEMINI_FLASH';

  constructor(
    private readonly getApiKey: () => string | undefined,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async summarize(input: SummarizerInput): Promise<SummarizationResult> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('NO_GEMINI_API_KEY');
    }

    const combinedBody = [
      `Tiêu đề: ${input.item.title}`,
      `Nguồn: ${input.item.source}`,
      input.item.senderEmail ? `Người gửi: ${input.item.senderEmail}` : '',
      input.item.lecturerName ? `Giảng viên: ${input.item.lecturerName}` : '',
      `Nội dung:\n${input.item.rawContent.slice(0, 4500)}`,
      input.extractedAttachmentText
        ? `Nội dung file đính kèm:\n${input.extractedAttachmentText.slice(0, 6000)}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const prompt = `Bạn là trợ lý học tập của sinh viên Khoa CNTT (FIT) - Trường ĐH Khoa học Tự nhiên ĐHQG-HCM (HCMUS).
Hãy đọc kỹ thông báo (kể cả nội dung file đính kèm) và trả về JSON đúng schema sau:
- summary: Tóm tắt ngắn gọn 2-3 câu bằng tiếng Việt rõ ràng: việc gì, đối tượng áp dụng (khóa/ngành), mốc thời gian hoặc điểm ĐRL/chuyên đề quan trọng.
- category: Chọn 1 trong ['DRL', 'CHUYEN_DE', 'DEADLINE', 'LICH_THI', 'LICH_HOC', 'GIANG_VIEN', 'HOC_VU', 'HOC_PHI', 'OTHER']. Chọn 'HOC_PHI' cho đóng học phí, gia hạn học phí, đăng ký/hiệu chỉnh học phần (ĐKHP).
- campus: Chọn 'CS1' (227 Nguyễn Văn Cừ, Q.5), 'CS2' (Linh Trung, Thủ Đức, ĐHQG), 'ONLINE' (Zoom/Meet/Teams), hoặc 'UNKNOWN'.
- locationText: Địa điểm cụ thể (ví dụ "Hội trường I - CS1" hoặc "Phòng E204 - CS2").
- eventStartAt: ISO-8601 (+07:00) nếu là sự kiện/chuyên đề/lịch thi có ngày giờ, ngược lại null.
- deadlineAt: ISO-8601 (+07:00) nếu có hạn chót nộp bài/đăng ký, ngược lại null.
- registrationUrl: Link form đăng ký (forms.gle, forms.office.com, hcmus.drl.vn) nếu có, ngược lại null.
- isImportant: true nếu liên quan ĐRL, chuyên đề, lịch thi, deadline, thông báo giảng viên/học vụ; false nếu là quảng cáo/spam không liên quan sinh viên.
- priorityScore: 0 đến 100.
- tags: Tối đa 4 nhãn ngắn (vd: ["ĐRL", "+5đ", "CS2", "K23"]).

Dữ liệu đầu vào:
${combinedBody}`;

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await this.fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(12_000),
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`GEMINI_HTTP_${response.status}`);
    }

    const json = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error('GEMINI_EMPTY_RESPONSE');
    }

    const parsed = GeminiResponseSchema.parse(JSON.parse(rawText));
    return {
      summary: parsed.summary,
      category: parsed.category,
      campus: parsed.campus,
      locationText: parsed.locationText ?? undefined,
      eventStartAt: parsed.eventStartAt ?? input.item.eventStartAt,
      deadlineAt: parsed.deadlineAt ?? input.item.deadlineAt,
      registrationUrl: parsed.registrationUrl ?? undefined,
      isImportant: parsed.isImportant,
      priorityScore: Math.round(parsed.priorityScore),
      tags: parsed.tags.slice(0, 5),
      summarizedBy: 'GEMINI',
    };
  }
}

export class LocalHeuristicStrategy implements ISummarizerStrategy {
  readonly name = 'LOCAL_HEURISTIC';

  async summarize(input: SummarizerInput): Promise<SummarizationResult> {
    const fullText = [
      input.item.title,
      input.item.rawContent,
      input.extractedAttachmentText,
    ]
      .filter(Boolean)
      .join('\n');

    const norm = stripVietnameseAccents(fullText);
    const senderNorm = stripVietnameseAccents(
      `${input.item.senderEmail ?? ''} ${input.item.lecturerName ?? ''}`,
    );

    const category = this.classifyCategory(input.item, norm, senderNorm);
    const campusInfo = detectHcmusCampus(fullText, input.item.locationHint);
    const registrationUrl = extractRegistrationUrl(fullText);
    const extractedDates = extractEventAndDeadlineDates(fullText);

    const isSpam =
      category === 'OTHER' &&
      /(khuyen mai|giam gia|shopee|lazada|tuyen dung sale|voucher|quang cao)/.test(
        norm,
      );

    const tags = new Set<string>(input.item.tags ?? []);
    if (category === 'DRL') tags.add('ĐRL');
    if (category === 'CHUYEN_DE') tags.add('Chuyên đề');
    if (category === 'LICH_THI') tags.add('Lịch thi');
    if (category === 'GIANG_VIEN') tags.add('Giảng viên');
    if (category === 'HOC_PHI') tags.add('Học phí & ĐKHP');
    if (campusInfo.campus !== 'UNKNOWN') tags.add(campusInfo.campus);
    if (input.item.attachments && input.item.attachments.length > 0) {
      tags.add('Có file đính kèm');
    }

    const priorityScore = this.computePriority(category, senderNorm, Boolean(registrationUrl), isSpam);
    const summary = this.buildExtractiveSummary(
      input.item.title,
      input.item.rawContent,
      input.extractedAttachmentText,
      campusInfo.locationText,
    );

    const deadlineAt =
      input.item.deadlineAt ??
      extractedDates.deadlineAt ??
      (category === 'DEADLINE' || category === 'DRL' || category === 'HOC_PHI'
        ? extractedDates.eventStartAt
        : undefined);
    const eventStartAt =
      input.item.eventStartAt ??
      extractedDates.eventStartAt ??
      (category === 'CHUYEN_DE' || category === 'LICH_THI' || category === 'LICH_HOC'
        ? extractedDates.deadlineAt
        : undefined);

    return {
      summary,
      category,
      campus: campusInfo.campus,
      locationText: campusInfo.locationText,
      eventStartAt,
      deadlineAt,
      registrationUrl,
      isImportant: !isSpam && priorityScore >= 55,
      priorityScore,
      tags: Array.from(tags).slice(0, 5),
      summarizedBy: 'LOCAL_HEURISTIC',
    };
  }

  private classifyCategory(
    item: RawAcademicItem,
    norm: string,
    senderNorm: string,
  ): ItemCategory {
    if (item.preDetectedCategory) return item.preDetectedCategory;

    if (
      /\b(hoc phi|dong hoc phi|gia han hoc phi|no hoc phi|dang ky hoc phan|hieu chinh dkhp|dkhp)\b/.test(
        norm,
      )
    ) {
      return 'HOC_PHI';
    }
    if (
      senderNorm.includes('diemrenluyen') ||
      /\b(diem ren luyen|ren luyen|minh chung|cong diem|drl)\b/.test(norm)
    ) {
      return 'DRL';
    }
    if (
      /\b(chuyen de|seminar|hoi thao|talkshow|workshop|dien gia)\b/.test(norm)
    ) {
      return 'CHUYEN_DE';
    }
    if (/\b(lich thi|phong thi|ca thi|thi cuoi ky|thi giua ky)\b/.test(norm)) {
      return 'LICH_THI';
    }
    if (
      /\b(nghi hoc|hoc bu|doi phong|doi lich|thoi khoa bieu|thay doi phong|chuyen phong|chuyen sang online)\b/.test(
        norm,
      ) ||
      Boolean(item.lecturerName) ||
      senderNorm.includes('@fit.hcmus.edu.vn')
    ) {
      return 'GIANG_VIEN';
    }
    if (
      item.source === 'FIT_MOODLE' ||
      /\b(deadline|han nop|nop bai|do an|bai tap|assignment|quiz)\b/.test(norm)
    ) {
      return 'DEADLINE';
    }
    if (
      senderNorm.includes('ctsv') ||
      senderNorm.includes('hcmus.edu.vn') ||
      /\b(hoc bong|tot nghiep|ctsv)\b/.test(norm)
    ) {
      return 'HOC_VU';
    }
    return 'OTHER';
  }

  private computePriority(
    category: ItemCategory,
    senderNorm: string,
    hasForm: boolean,
    isSpam: boolean,
  ): number {
    if (isSpam) return 10;
    let score = 50;
    if (category === 'HOC_PHI') score = 98;
    else if (category === 'LICH_THI') score = 95;
    else if (category === 'DRL') score = 90;
    else if (category === 'DEADLINE') score = 88;
    else if (category === 'CHUYEN_DE') score = 85;
    else if (category === 'GIANG_VIEN') score = 86;
    else if (category === 'HOC_VU') score = 75;

    if (senderNorm.includes('hcmus.edu.vn')) score = Math.min(100, score + 5);
    if (hasForm) score = Math.min(100, score + 4);
    return score;
  }

  private buildExtractiveSummary(
    title: string,
    rawContent: string,
    attachmentText: string,
    locationText?: string,
  ): string {
    const merged = [rawContent, attachmentText].filter(Boolean).join('\n');
    const sentences = merged
      .replace(/\r/g, '')
      .split(/(?<=[.!?\n])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 18 && s.length <= 260);

    const priorityPattern =
      /(hạn|nộp|đăng ký|chuyên đề|rèn luyện|điểm|phòng|cơ sở|nghỉ|học bù|thi|ngày|giờ|sinh viên|minh chứng)/i;

    const picked: string[] = [];
    for (const s of sentences) {
      if (priorityPattern.test(s) && !picked.includes(s)) {
        picked.push(s);
      }
      if (picked.length >= 2) break;
    }

    if (picked.length === 0 && sentences.length > 0) {
      picked.push(...sentences.slice(0, 2));
    }

    let summary = picked.join(' ');
    if (!summary) {
      summary = title;
    }
    if (locationText && !stripVietnameseAccents(summary).includes(stripVietnameseAccents(locationText))) {
      summary = `${summary} (Địa điểm: ${locationText})`;
    }
    return summary.slice(0, 320);
  }
}

export class FallbackSummarizerStrategy implements ISummarizerStrategy {
  readonly name = 'GEMINI_WITH_LOCAL_FALLBACK';

  constructor(
    private readonly primary: GeminiFlashStrategy,
    private readonly fallback: LocalHeuristicStrategy,
    private readonly isGeminiEnabled: () => boolean,
  ) {}

  async summarize(input: SummarizerInput): Promise<SummarizationResult> {
    if (this.isGeminiEnabled()) {
      try {
        return await this.primary.summarize(input);
      } catch (err) {
        console.warn(
          '[FallbackSummarizer] Gemini unavailable, falling back to local heuristic:',
          err instanceof Error ? err.message : err,
        );
      }
    }
    return this.fallback.summarize(input);
  }
}
