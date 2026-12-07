import { afterEach, describe, expect, it } from 'vitest';
import { DomainEventBus } from '../../src/main/events/DomainEventBus';
import { AttachmentParserRegistry } from '../../src/main/pipeline/AttachmentParsers';
import { extractVietnameseDateIso } from '../../src/main/pipeline/CampusExtractor';
import { evaluateFbGroupPost } from '../../src/main/pipeline/FbPostClassifier';
import { IngestionPipeline } from '../../src/main/pipeline/IngestionPipeline';
import { LocalHeuristicStrategy } from '../../src/main/pipeline/SummarizerStrategies';
import { AcademicRepository } from '../../src/main/storage/AcademicRepository';
import { DatabaseManager } from '../../src/main/storage/DatabaseManager';
import { DEFAULT_FILTER_RULE } from '../../src/main/storage/FilterSpecification';
import { toVietnamDateKey } from '../../src/shared/date-utils';
import { DEFAULT_TRUSTED_FB_AUTHORS } from '../../src/shared/hcmus-constants';

describe('FB Group 4-Layer Q&A Filter & Edge Cases', () => {
  let dbManager: DatabaseManager | null = null;

  afterEach(() => {
    dbManager?.close();
    dbManager = null;
  });

  it('keeps official announcements from personal accounts and completely drops student Q&A posts', async () => {
    dbManager = new DatabaseManager(':memory:');
    const repo = new AcademicRepository(dbManager);
    const bus = new DomainEventBus();
    const pipeline = new IngestionPipeline(
      repo,
      bus,
      new LocalHeuristicStrategy(() => DEFAULT_TRUSTED_FB_AUTHORS),
      new AttachmentParserRegistry(),
      () => DEFAULT_FILTER_RULE,
    );

    // 1. Official announcement posted via personal account using standard format
    const officialPost = await pipeline.ingest({
      externalId: 'fb-official-personal',
      source: 'FB_GROUP',
      title: '[THÔNG BÁO] Đăng ký tham gia Chuyên đề AI chiều thứ 5',
      rawContent:
        'Thân gửi các bạn sinh viên,\nThời gian: 14:00 ngày 10/12/2026\nĐịa điểm: Hội trường I - CS1\nLink đăng ký: https://forms.gle/abc123',
      lecturerName: 'Nguyễn Minh Hùng',
      publishedAt: '2026-12-07T08:00:00+07:00',
      fbMeta: { authorRole: 'MEMBER', isPinnedOrFeatured: false, isManualPin: false },
    });

    expect(officialPost.shouldStop).toBe(false);
    expect(officialPost.persistedItem?.category).toBe('CHUYEN_DE');

    // 2. Student Q&A post containing exact high-priority keywords ("điểm rèn luyện", "học phí")
    const qaPost1 = await pipeline.ingest({
      externalId: 'fb-qa-drl',
      source: 'FB_GROUP',
      title: 'Cho em hỏi về điểm rèn luyện HK1',
      rawContent:
        'Mọi người ơi cho em hỏi điểm rèn luyện HK1 chừng nào mới chốt vậy ạ? Em nộp minh chứng tuần trước mà chưa thấy cộng?',
      lecturerName: 'Sinh viên K24',
      publishedAt: '2026-12-07T09:00:00+07:00',
      fbMeta: { authorRole: 'MEMBER', isPinnedOrFeatured: false, isManualPin: false },
    });

    expect(qaPost1.shouldStop).toBe(true);
    expect(qaPost1.stopReason).toBe('FILTERED_OUT');
    expect(qaPost1.persistedItem).toBeUndefined();

    // 3. Anonymous student post asking about tuition
    const qaAnon = await pipeline.ingest({
      externalId: 'fb-qa-anon',
      source: 'FB_GROUP',
      title: 'Hỏi về học phí',
      rawContent: 'Đóng học phí trễ 2 ngày có bị khóa thi không anh chị ơi?',
      lecturerName: 'Thành viên ẩn danh',
      publishedAt: '2026-12-07T09:30:00+07:00',
      fbMeta: { authorRole: 'ANONYMOUS', isManualPin: false },
    });

    expect(qaAnon.shouldStop).toBe(true);
    expect(qaAnon.stopReason).toBe('FILTERED_OUT');

    // Confirm Q&A posts were never written to SQLite
    expect(repo.countItems()).toBe(1);

    // 4. Manual pin by the student always bypasses Q&A filter
    const manualPin = evaluateFbGroupPost({
      title: 'Hỏi đáp bài tập',
      content: 'Cho mình hỏi câu 3 làm sao?',
      author: 'Bạn cùng lớp',
      isManualPin: true,
    });
    expect(manualPin.intent).toBe('OFFICIAL_ANNOUNCEMENT');
  });

  it('guards date parsing against score fractions, invalid dates, cross-year rollover, and UTC+7 shifts', () => {
    const decRef = new Date('2026-12-07T10:00:00+07:00');

    // Score fraction "8/10 điểm" and "24/7" must NOT turn into Oct 8 or Jul 24
    expect(
      extractVietnameseDateIso('Sinh viên đạt 8/10 điểm quá trình, hỗ trợ 24/7.', decRef),
    ).toBeUndefined();

    // Invalid calendar date 31/02/2026 must be rejected
    expect(extractVietnameseDateIso('Hạn chót ngày 31/02/2026', decRef)).toBeUndefined();

    // Short date 05/01 parsed in December 2026 rolls over to January 2027
    expect(extractVietnameseDateIso('Hạn nộp hồ sơ trước 05/01', decRef)).toBe(
      '2027-01-05T08:30:00+07:00',
    );

    // UTC 17:05Z is 00:05 the next day in Vietnam (UTC+7)
    expect(toVietnamDateKey('2026-12-08T17:05:00.000Z')).toBe('2026-12-09');
  });
});
