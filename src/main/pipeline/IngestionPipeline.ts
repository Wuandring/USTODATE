import { createHash } from 'node:crypto';
import type {
  CampusCode,
  FilterRuleNode,
  RawAcademicItem,
  UnifiedAcademicItem,
} from '../../shared/types';
import type { DomainEventBus } from '../events/DomainEventBus';
import type { AcademicRepository } from '../storage/AcademicRepository';
import { buildSpecificationFromRule } from '../storage/FilterSpecification';
import { AttachmentParserRegistry } from './AttachmentParsers';
import { detectHcmusCampus, extractRegistrationUrl } from './CampusExtractor';
import { extractScheduleOverride } from './ScheduleOverrideExtractor';
import type {
  ISummarizerStrategy,
  SummarizationResult,
} from './SummarizerStrategies';

export interface PipelineContext {
  raw: RawAcademicItem;
  contentHash: string;
  extractedAttachmentText: string;
  summarization?: SummarizationResult;
  persistedItem?: UnifiedAcademicItem;
  shouldStop: boolean;
  stopReason?: 'DUPLICATE' | 'FILTERED_OUT';
}

export interface PipelineHandler {
  setNext(next: PipelineHandler): PipelineHandler;
  handle(ctx: PipelineContext): Promise<PipelineContext>;
}

abstract class BasePipelineHandler implements PipelineHandler {
  private nextHandler?: PipelineHandler;

  setNext(next: PipelineHandler): PipelineHandler {
    this.nextHandler = next;
    return next;
  }

  async handle(ctx: PipelineContext): Promise<PipelineContext> {
    const updated = await this.process(ctx);
    if (updated.shouldStop || !this.nextHandler) {
      return updated;
    }
    return this.nextHandler.handle(updated);
  }

  protected abstract process(ctx: PipelineContext): Promise<PipelineContext>;
}

export class DeduplicationHandler extends BasePipelineHandler {
  constructor(private readonly repo: AcademicRepository) {
    super();
  }

  protected async process(ctx: PipelineContext): Promise<PipelineContext> {
    const existing = this.repo.getItemBySourceExternalId(
      ctx.raw.source,
      ctx.raw.externalId,
    );
    if (existing && existing.contentHash === ctx.contentHash) {
      ctx.shouldStop = true;
      ctx.stopReason = 'DUPLICATE';
      ctx.persistedItem = existing;
    }
    return ctx;
  }
}

export class AttachmentExtractHandler extends BasePipelineHandler {
  constructor(private readonly parserRegistry: AttachmentParserRegistry) {
    super();
  }

  protected async process(ctx: PipelineContext): Promise<PipelineContext> {
    if (!ctx.raw.attachments || ctx.raw.attachments.length === 0) {
      return ctx;
    }
    const parts: string[] = [];
    for (const att of ctx.raw.attachments) {
      const text = await this.parserRegistry.extractAttachmentText(
        att.fileName,
        att.content,
        att.mimeType,
      );
      if (text) {
        parts.push(`[Tệp ${att.fileName}]\n${text}`);
      }
    }
    ctx.extractedAttachmentText = parts.join('\n\n');
    return ctx;
  }
}

export class SummarizeClassifyHandler extends BasePipelineHandler {
  constructor(
    private readonly summarizer: ISummarizerStrategy,
    private readonly getFilterRule: () => FilterRuleNode,
  ) {
    super();
  }

  protected async process(ctx: PipelineContext): Promise<PipelineContext> {
    const result = await this.summarizer.summarize({
      item: ctx.raw,
      extractedAttachmentText: ctx.extractedAttachmentText,
    });
    ctx.summarization = result;

    // Hard-drop Student Q&A or Spam before FilterSpecification can match keywords
    if (result.isRejectedQaOrSpam) {
      ctx.shouldStop = true;
      ctx.stopReason = 'FILTERED_OUT';
      return ctx;
    }

    // Evaluate user-configured Specification rule from Settings
    const candidate: UnifiedAcademicItem = {
      id: 'preview',
      externalId: ctx.raw.externalId,
      source: ctx.raw.source,
      category: result.category,
      title: ctx.raw.title,
      rawContent: ctx.raw.rawContent,
      summary: result.summary,
      courseCode: ctx.raw.courseCode,
      lecturerName: ctx.raw.lecturerName,
      senderEmail: ctx.raw.senderEmail,
      publishedAt: ctx.raw.publishedAt,
      eventStartAt: result.eventStartAt,
      deadlineAt: result.deadlineAt,
      campus: result.campus,
      locationText: result.locationText,
      registrationUrl: result.registrationUrl,
      sourceUrl: ctx.raw.sourceUrl,
      attachmentNames: (ctx.raw.attachments ?? []).map((a) => a.fileName),
      tags: result.tags,
      priorityScore: result.priorityScore,
      isRead: false,
      isPinned: false,
      isImportant: result.isImportant,
      summarizedBy: result.summarizedBy,
      contentHash: ctx.contentHash,
      createdAt: ctx.raw.publishedAt,
      updatedAt: ctx.raw.publishedAt,
    };

    const spec = buildSpecificationFromRule(this.getFilterRule());
    const matchesUserFilter = spec.isSatisfiedBy(candidate);

    // A synthetic school sender alone should not trigger a toast for every campus story.
    if (candidate.source === 'HCMUS_WEB' && !candidate.deadlineAt && !candidate.registrationUrl
        && !spec.isSatisfiedBy({ ...candidate, senderEmail: undefined })
        && !/thông báo|học bổng|tốt nghiệp|tuyển sinh|đăng ký|học phí|rèn luyện/i.test(candidate.title)) {
      result.isImportant = false;
      result.priorityScore = Math.min(40, result.priorityScore);
      return ctx;
    }

    if (!result.isImportant && !matchesUserFilter) {
      ctx.shouldStop = true;
      ctx.stopReason = 'FILTERED_OUT';
    } else if (matchesUserFilter) {
      result.isImportant = true;
    }

    return ctx;
  }
}

export class CampusAndFormExtractHandler extends BasePipelineHandler {
  protected async process(ctx: PipelineContext): Promise<PipelineContext> {
    if (!ctx.summarization) return ctx;
    const combined = `${ctx.raw.title}\n${ctx.raw.rawContent}\n${ctx.extractedAttachmentText}`;

    if (ctx.summarization.campus === 'UNKNOWN') {
      const detected = detectHcmusCampus(combined, ctx.raw.locationHint);
      ctx.summarization.campus = detected.campus;
      if (!ctx.summarization.locationText && detected.locationText) {
        ctx.summarization.locationText = detected.locationText;
      }
    }

    if (!ctx.summarization.registrationUrl) {
      ctx.summarization.registrationUrl = extractRegistrationUrl(combined);
    }

    return ctx;
  }
}

export class PersistAndNotifyHandler extends BasePipelineHandler {
  constructor(
    private readonly repo: AcademicRepository,
    private readonly eventBus: DomainEventBus,
    private readonly isDemoModeItem = false,
  ) {
    super();
  }

  protected async process(ctx: PipelineContext): Promise<PipelineContext> {
    if (!ctx.summarization) return ctx;
    const s = ctx.summarization;
    const previous = this.repo.getItemBySourceExternalId(ctx.raw.source, ctx.raw.externalId);

    const combinedRaw = ctx.extractedAttachmentText
      ? `${ctx.raw.rawContent}\n\n--- Nội dung file đính kèm ---\n${ctx.extractedAttachmentText}`
      : ctx.raw.rawContent;

    const saved = this.repo.upsertItem({
      externalId: ctx.raw.externalId,
      source: ctx.raw.source,
      category: s.category,
      title: ctx.raw.title,
      rawContent: combinedRaw,
      summary: s.summary,
      courseCode: ctx.raw.courseCode,
      lecturerName: ctx.raw.lecturerName,
      senderEmail: ctx.raw.senderEmail,
      publishedAt: ctx.raw.publishedAt,
      eventStartAt: s.eventStartAt ?? ctx.raw.eventStartAt,
      eventEndAt: ctx.raw.eventEndAt,
      deadlineAt: s.deadlineAt ?? ctx.raw.deadlineAt,
      campus: s.campus as CampusCode,
      locationText: s.locationText ?? ctx.raw.locationHint,
      registrationUrl: s.registrationUrl,
      sourceUrl: ctx.raw.sourceUrl,
      attachmentNames: (ctx.raw.attachments ?? []).map((a) => a.fileName),
      tags: s.tags,
      priorityScore: s.priorityScore,
      isRead: false,
      isPinned: false,
      isImportant: s.isImportant,
      summarizedBy: s.summarizedBy,
      contentHash: ctx.contentHash,
      isDemo: this.isDemoModeItem,
    });

    const changedDates = previous && (
      (saved.deadlineAt && Date.parse(saved.deadlineAt) !== Date.parse(previous.deadlineAt ?? '')) ||
      (saved.eventStartAt && Date.parse(saved.eventStartAt) !== Date.parse(previous.eventStartAt ?? ''))
    );
    const importantUpdate = Boolean(previous && saved.isImportant &&
      (changedDates || saved.title !== previous.title || saved.locationText !== previous.locationText));
    if (importantUpdate && saved.isRead) {
      this.repo.markItemRead(saved.id, false);
      saved.isRead = false;
    }
    ctx.persistedItem = saved;

    // Auto-extract sudden room changes, cancellations, or makeup classes
    const detectedOverride = extractScheduleOverride(
      saved,
      this.repo.getWeeklyClasses(),
    );
    if (detectedOverride) {
      this.repo.upsertScheduleOverride({
        ...detectedOverride,
        id: `ovr-${saved.id}-${detectedOverride.targetDate}`,
        isDemo: this.isDemoModeItem,
      });
    }

    this.eventBus.emit('ITEM_INGESTED', { item: saved, isNew: !previous || importantUpdate });

    // Check same-day CS1 <-> CS2 conflict
    const targetIso = saved.deadlineAt ?? saved.eventStartAt;
    if (targetIso && (saved.campus === 'CS1' || saved.campus === 'CS2')) {
      const dateKey = targetIso.slice(0, 10);
      const conflict = this.repo.getCampusConflictForDate(dateKey);
      if (conflict.hasConflict && conflict.detail) {
        this.eventBus.emit('CAMPUS_CONFLICT_DETECTED', {
          date: dateKey,
          detail: conflict.detail,
          triggerItem: saved,
        });
      }
    }

    return ctx;
  }
}

/**
 * Design Pattern #2: Chain of Responsibility Pipeline
 */
export class IngestionPipeline {
  private readonly head: PipelineHandler;

  constructor(
    private readonly repo: AcademicRepository,
    private readonly eventBus: DomainEventBus,
    private readonly summarizer: ISummarizerStrategy,
    private readonly parserRegistry: AttachmentParserRegistry,
    private readonly getFilterRule: () => FilterRuleNode,
    isDemoMode = false,
  ) {
    const dedup = new DeduplicationHandler(repo);
    const extract = new AttachmentExtractHandler(parserRegistry);
    const summarize = new SummarizeClassifyHandler(summarizer, getFilterRule);
    const campusForm = new CampusAndFormExtractHandler();
    const persist = new PersistAndNotifyHandler(repo, eventBus, isDemoMode);

    dedup
      .setNext(extract)
      .setNext(summarize)
      .setNext(campusForm)
      .setNext(persist);

    this.head = dedup;
  }

  static computeContentHash(raw: RawAcademicItem): string {
    const hash = createHash('sha256');
    hash.update(raw.source);
    hash.update('|');
    hash.update(raw.externalId);
    hash.update('|');
    hash.update(raw.title);
    hash.update('|');
    hash.update(raw.rawContent);
    hash.update('|');
    hash.update(raw.deadlineAt ?? '');
    hash.update('|');
    hash.update(raw.eventStartAt ?? '');
    hash.update('|');
    hash.update(raw.courseCode ?? '');
    hash.update('|');
    hash.update(raw.sourceUrl ?? '');
    hash.update('|');
    hash.update((raw.attachments ?? []).map((a) => `${a.fileName}:${a.content.length}`).join(','));
    return hash.digest('hex').slice(0, 16);
  }

  async ingest(raw: RawAcademicItem): Promise<PipelineContext> {
    const ctx: PipelineContext = {
      raw,
      contentHash: IngestionPipeline.computeContentHash(raw),
      extractedAttachmentText: '',
      shouldStop: false,
    };
    return this.head.handle(ctx);
  }

  async ingestMany(items: RawAcademicItem[]): Promise<PipelineContext[]> {
    const results: PipelineContext[] = [];
    for (const item of items) {
      results.push(await this.ingest(item));
    }
    return results;
  }
}
