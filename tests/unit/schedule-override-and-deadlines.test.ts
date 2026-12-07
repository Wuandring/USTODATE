import { afterEach, describe, expect, it } from 'vitest';
import { DomainEventBus } from '../../src/main/events/DomainEventBus';
import { AttachmentParserRegistry } from '../../src/main/pipeline/AttachmentParsers';
import { IngestionPipeline } from '../../src/main/pipeline/IngestionPipeline';
import { LocalHeuristicStrategy } from '../../src/main/pipeline/SummarizerStrategies';
import { AcademicRepository } from '../../src/main/storage/AcademicRepository';
import { DatabaseManager } from '../../src/main/storage/DatabaseManager';
import { DEFAULT_FILTER_RULE } from '../../src/main/storage/FilterSpecification';

describe('Sudden Schedule Overrides, Tuition Reminders & Dual-Milestone Events', () => {
  let dbManager: DatabaseManager | null = null;

  afterEach(() => {
    dbManager?.close();
    dbManager = null;
  });

  it('auto-detects ROOM_CHANGE and CANCELLED overrides, recalculating CS1<->CS2 conflicts', async () => {
    dbManager = new DatabaseManager(':memory:');
    const repo = new AcademicRepository(dbManager);
    const bus = new DomainEventBus();
    const pipeline = new IngestionPipeline(
      repo,
      bus,
      new LocalHeuristicStrategy(),
      new AttachmentParserRegistry(),
      () => DEFAULT_FILTER_RULE,
    );

    // 2026-12-10 is Thursday (dayOfWeek = 4) -> class at CS2 E302
    // 2026-12-11 is Friday (dayOfWeek = 5) -> class at CS1 I42 + CS2 F102
    repo.replaceWeeklyClasses([
      {
        id: 'cls-ai',
        courseCode: 'CSC14003',
        courseName: 'Nhập môn Trí tuệ nhân tạo',
        dayOfWeek: 4,
        startPeriod: 6,
        endPeriod: 9,
        startTime: '12:30',
        endTime: '16:00',
        room: 'E302',
        campus: 'CS2',
        semester: 'HK1 2026-2027',
      },
      {
        id: 'cls-se',
        courseCode: 'CSC13002',
        courseName: 'Nhập môn Công nghệ phần mềm',
        dayOfWeek: 5,
        startPeriod: 2,
        endPeriod: 5,
        startTime: '08:20',
        endTime: '12:00',
        room: 'I42',
        campus: 'CS1',
        semester: 'HK1 2026-2027',
      },
      {
        id: 'cls-net-fri',
        courseCode: 'CSC10008',
        courseName: 'Mạng máy tính',
        dayOfWeek: 5,
        startPeriod: 6,
        endPeriod: 8,
        startTime: '12:30',
        endTime: '15:10',
        room: 'F102',
        campus: 'CS2',
        semester: 'HK1 2026-2027',
      },
    ]);

    // 1. Sudden room change notice for CSC14003 on 10/12/2026 -> E105
    await pipeline.ingest({
      externalId: 'mail-room-change',
      source: 'OUTLOOK',
      title: '[CSC14003] Đổi phòng học ngày 10/12/2026 sang phòng E105',
      rawContent: 'Lớp CSC14003 đổi phòng từ E302 sang phòng E105 CS2 Linh Trung ngày 10/12/2026.',
      senderEmail: 'nnthao@fit.hcmus.edu.vn',
      publishedAt: '2026-12-07T08:00:00+07:00',
      eventStartAt: '2026-12-10T12:30:00+07:00',
    });

    // 2. Sudden cancellation notice for CSC13002 (CS1) on 11/12/2026
    await pipeline.ingest({
      externalId: 'mail-cancel-fri',
      source: 'OUTLOOK',
      title: '[CSC13002] Thầy báo nghỉ học ngày 11/12/2026',
      rawContent: 'Lớp CSC13002 tạm ngưng buổi học ngày 11/12/2026, sẽ học bù sau.',
      senderEmail: 'pmkhoi@fit.hcmus.edu.vn',
      publishedAt: '2026-12-07T08:30:00+07:00',
      eventStartAt: '2026-12-11T08:20:00+07:00',
    });

    const cells = repo.getMonthCalendar(2026, 12);
    const dec10 = cells.find((c) => c.date === '2026-12-10');
    const dec11 = cells.find((c) => c.date === '2026-12-11');

    expect(dec10?.overrides).toHaveLength(1);
    expect(dec10?.classes[0].room).toBe('E105');
    expect(dec10?.classes[0].override?.overrideType).toBe('ROOM_CHANGE');

    // Because CS1 class on Dec 11 is cancelled, Dec 11 has NO physical CS1<->CS2 conflict!
    expect(dec11?.overrides[0].overrideType).toBe('CANCELLED');
    expect(dec11?.hasCampusConflict).toBe(false);
  });

  it('classifies HOC_PHI tuition notices and splits dual-date events onto both deadline and event days', async () => {
    dbManager = new DatabaseManager(':memory:');
    const repo = new AcademicRepository(dbManager);
    const bus = new DomainEventBus();
    const pipeline = new IngestionPipeline(
      repo,
      bus,
      new LocalHeuristicStrategy(),
      new AttachmentParserRegistry(),
      () => DEFAULT_FILTER_RULE,
    );

    // Tuition notice
    const tuitionRes = await pipeline.ingest({
      externalId: 'portal-hp-1',
      source: 'HCMUS_PORTAL',
      title: 'Thông báo đóng học phí HK1 2026-2027 và hiệu chỉnh ĐKHP',
      rawContent: 'Sinh viên đóng học phí trước ngày 15/12/2026 qua cổng student.hcmus.edu.vn.',
      publishedAt: '2026-12-07T08:00:00+07:00',
    });
    expect(tuitionRes.persistedItem?.category).toBe('HOC_PHI');
    expect(tuitionRes.persistedItem?.deadlineAt).toContain('2026-12-15');

    // Dual-date seminar: registration deadline 17/12, physical event 19/12 at CS1
    repo.replaceWeeklyClasses([
      {
        id: 'cls-sat-cs2',
        courseCode: 'CSC10001',
        courseName: 'Cấu trúc dữ liệu',
        dayOfWeek: 6, // 2026-12-19 is Saturday
        startPeriod: 1,
        endPeriod: 3,
        startTime: '07:30',
        endTime: '10:10',
        room: 'E201',
        campus: 'CS2',
        semester: 'HK1 2026-2027',
      },
    ]);

    await pipeline.ingest({
      externalId: 'fb-dual-cd',
      source: 'FB_GROUP',
      title: 'Chuyên đề Hệ phân tán cho FIT',
      rawContent:
        'Hạn đăng ký form trước 17/12/2026 tại https://forms.gle/dist-fit. Sự kiện diễn ra lúc 14:00 ngày 19/12/2026 tại Hội trường I, 227 Nguyễn Văn Cừ Q5.',
      publishedAt: '2026-12-07T09:00:00+07:00',
    });

    const cells = repo.getMonthCalendar(2026, 12);
    const dec17 = cells.find((c) => c.date === '2026-12-17');
    const dec19 = cells.find((c) => c.date === '2026-12-19');

    expect(dec17?.itemEntries.some((e) => e.milestoneType === 'DEADLINE_MILESTONE')).toBe(
      true,
    );
    expect(dec17?.hasCampusConflict).toBe(false);

    expect(dec19?.itemEntries.some((e) => e.milestoneType === 'EVENT_OCCURRENCE')).toBe(
      true,
    );
    expect(dec19?.hasCampusConflict).toBe(true);
  });
});
