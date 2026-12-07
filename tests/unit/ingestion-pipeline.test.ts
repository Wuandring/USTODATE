import { afterEach, describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { DomainEventBus } from '../../src/main/events/DomainEventBus';
import { AttachmentParserRegistry } from '../../src/main/pipeline/AttachmentParsers';
import { IngestionPipeline } from '../../src/main/pipeline/IngestionPipeline';
import {
  FallbackSummarizerStrategy,
  GeminiFlashStrategy,
  LocalHeuristicStrategy,
} from '../../src/main/pipeline/SummarizerStrategies';
import { AcademicRepository } from '../../src/main/storage/AcademicRepository';
import { DatabaseManager } from '../../src/main/storage/DatabaseManager';
import { DEFAULT_FILTER_RULE } from '../../src/main/storage/FilterSpecification';

describe('IngestionPipeline (Chain of Responsibility + Fallback Strategy)', () => {
  let dbManager: DatabaseManager | null = null;

  afterEach(() => {
    dbManager?.close();
    dbManager = null;
  });

  it('extracts attachment text, falls back from failing Gemini to LocalHeuristic, persists, emits events, and deduplicates repeats', async () => {
    dbManager = new DatabaseManager(':memory:');
    const repo = new AcademicRepository(dbManager);
    const bus = new DomainEventBus();

    // Seed a Wednesday CS2 class so a Wednesday CS1 item triggers CAMPUS_CONFLICT_DETECTED
    repo.replaceWeeklyClasses([
      {
        id: 'cls-net',
        courseCode: 'CSC10008',
        courseName: 'Mạng máy tính',
        dayOfWeek: 3,
        startPeriod: 1,
        endPeriod: 3,
        startTime: '07:30',
        endTime: '10:10',
        room: 'F102',
        campus: 'CS2',
        semester: 'HK1 2026-2027',
      },
    ]);

    const failingGemini = new GeminiFlashStrategy(
      () => 'fake-key',
      (async () => {
        throw new Error('NETWORK_TIMEOUT');
      }) as unknown as typeof fetch,
    );
    const fallbackSummarizer = new FallbackSummarizerStrategy(
      failingGemini,
      new LocalHeuristicStrategy(),
      () => true,
    );

    const pipeline = new IngestionPipeline(
      repo,
      bus,
      fallbackSummarizer,
      new AttachmentParserRegistry(),
      () => DEFAULT_FILTER_RULE,
    );

    const ingestedEvents: string[] = [];
    const conflictEvents: string[] = [];
    bus.subscribe('ITEM_INGESTED', (e) => ingestedEvents.push(e.item.externalId));
    bus.subscribe('CAMPUS_CONFLICT_DETECTED', (e) => conflictEvents.push(e.date));

    // Create an Excel attachment carrying the actual campus + DRL registration link
    const wb = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ['Su kien', 'Dia diem', 'Link dang ky'],
      [
        'Ngày hội Hiến máu - Cộng 5 điểm rèn luyện Mục 3',
        'Hội trường I, 227 Nguyễn Văn Cừ, Q5',
        'https://forms.gle/hienmauCS1',
      ],
    ]);
    XLSX.utils.book_append_sheet(wb, sheet, 'ThongTin');
    const xlsxBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    const rawItem = {
      externalId: 'mail-drl-99',
      source: 'OUTLOOK' as const,
      title: 'Thông báo hoạt động sinh viên tháng 12',
      rawContent: 'Chào các bạn, vui lòng xem chi tiết kế hoạch trong file đính kèm.',
      senderEmail: 'congtacsinhvien@hcmus.edu.vn',
      publishedAt: '2026-12-07T08:00:00+07:00',
      eventStartAt: '2026-12-09T13:30:00+07:00',
      attachments: [{ fileName: 'ke-hoach.xlsx', content: xlsxBuf }],
    };

    const firstPass = await pipeline.ingest(rawItem);
    expect(firstPass.shouldStop).toBe(false);
    expect(firstPass.persistedItem).toBeDefined();
    expect(firstPass.persistedItem?.category).toBe('DRL');
    expect(firstPass.persistedItem?.campus).toBe('CS1');
    expect(firstPass.persistedItem?.registrationUrl).toBe(
      'https://forms.gle/hienmauCS1',
    );
    expect(firstPass.persistedItem?.summarizedBy).toBe('LOCAL_HEURISTIC');
    expect(ingestedEvents).toEqual(['mail-drl-99']);
    expect(conflictEvents).toEqual(['2026-12-09']);

    // Second pass with identical content must short-circuit as DUPLICATE
    const secondPass = await pipeline.ingest(rawItem);
    expect(secondPass.shouldStop).toBe(true);
    expect(secondPass.stopReason).toBe('DUPLICATE');
    expect(ingestedEvents).toHaveLength(1);
  });
});
