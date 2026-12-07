import { afterEach, describe, expect, it } from 'vitest';
import {
  detectHcmusCampus,
  extractRegistrationUrl,
} from '../../src/main/pipeline/CampusExtractor';
import { AcademicRepository } from '../../src/main/storage/AcademicRepository';
import { DatabaseManager } from '../../src/main/storage/DatabaseManager';

describe('CampusExtractor & Same-Day CS1<->CS2 Conflict Detection', () => {
  let dbManager: DatabaseManager | null = null;

  afterEach(() => {
    dbManager?.close();
    dbManager = null;
  });

  it('distinguishes CS1, CS2, and ONLINE accurately', () => {
    expect(
      detectHcmusCampus('Hội thảo diễn ra tại Hội trường I, 227 Nguyễn Văn Cừ Q5').campus,
    ).toBe('CS1');

    expect(
      detectHcmusCampus('Thực hành tại Phòng E204, Cơ sở 2 Linh Trung Thủ Đức').campus,
    ).toBe('CS2');

    expect(
      detectHcmusCampus('Tham gia trực tuyến qua link https://meet.google.com/abc-defg-hij')
        .campus,
    ).toBe('ONLINE');
  });

  it('extracts registration form URLs (forms.gle / forms.office.com / hcmus.drl.vn)', () => {
    const url = extractRegistrationUrl(
      'Đăng ký tham gia chuyên đề tại https://forms.gle/abcXYZ123 trước 18h!',
    );
    expect(url).toBe('https://forms.gle/abcXYZ123');
  });

  it('flags hasCampusConflict when classes at CS2 overlap same-day seminar at CS1', () => {
    dbManager = new DatabaseManager(':memory:');
    const repo = new AcademicRepository(dbManager);

    // 2026-12-09 is a Wednesday (dayOfWeek = 3)
    repo.replaceWeeklyClasses([
      {
        id: 'cls-os',
        courseCode: 'CSC10007',
        courseName: 'Hệ điều hành',
        dayOfWeek: 3,
        startPeriod: 1,
        endPeriod: 4,
        startTime: '07:30',
        endTime: '11:00',
        room: 'E204',
        campus: 'CS2',
        semester: 'HK1 2026-2027',
      },
    ]);

    repo.upsertItem({
      externalId: 'sem-nvc',
      source: 'FB_GROUP',
      category: 'CHUYEN_DE',
      title: 'Chuyên đề AI & Cloud Computing',
      rawContent: 'Tổ chức lúc 14:00 ngày 09/12/2026 tại Hội trường I, 227 NVC.',
      summary: 'Chuyên đề chiều thứ 4 tại CS1 NVC.',
      publishedAt: '2026-12-07T08:00:00+07:00',
      eventStartAt: '2026-12-09T14:00:00+07:00',
      campus: 'CS1',
      locationText: 'Hội trường I - CS1',
      attachmentNames: [],
      tags: ['Chuyên đề', 'CS1'],
      priorityScore: 90,
      isRead: false,
      isPinned: false,
      isImportant: true,
      summarizedBy: 'LOCAL_HEURISTIC',
      contentHash: 'sem-nvc-hash',
    });

    const cells = repo.getMonthCalendar(2026, 12);
    const dec09 = cells.find((c) => c.date === '2026-12-09');
    expect(dec09).toBeDefined();
    expect(dec09?.hasCampusConflict).toBe(true);
    expect(dec09?.campusesPresent).toContain('CS1');
    expect(dec09?.campusesPresent).toContain('CS2');
    expect(dec09?.stickers).toContain('CONFLICT');
  });
});
