import { afterEach, describe, expect, it } from 'vitest';
import { buildUstodateIcsCalendar } from '../../src/main/export/CalendarIcsExporter';
import { AcademicRepository } from '../../src/main/storage/AcademicRepository';
import { DatabaseManager } from '../../src/main/storage/DatabaseManager';

describe('Manual CRUD, Clean Defaults, and iCalendar Exporter', () => {
  let dbManager: DatabaseManager | null = null;

  afterEach(() => {
    dbManager?.close();
    dbManager = null;
  });

  it('generates a unique persistent pairing code and migrates the shared legacy default', () => {
    dbManager = new DatabaseManager(':memory:');
    const repo = new AcademicRepository(dbManager);
    const initial = repo.getSettings();
    expect(initial.extensionPairToken).toMatch(/^[a-f0-9-]{36}$/);
    expect(repo.getSettings().extensionPairToken).toBe(initial.extensionPairToken);
    repo.saveSettings({ ...initial, extensionPairToken: 'ustodate-local-47821', syncIntervalMinutes: 30 });
    const migrated = repo.getSettings();
    expect(migrated.extensionPairToken).toMatch(/^[a-f0-9-]{36}$/);
    expect(migrated.extensionPairToken).not.toBe(initial.extensionPairToken);
    expect(migrated.syncIntervalMinutes).toBe(30);
    expect(new AcademicRepository(dbManager).getSettings().extensionPairToken).toBe(migrated.extensionPairToken);
  });

  it('defaults real app installs to clean non-demo mode and preserves manual classes/exams/grades across Portal sync', () => {
    dbManager = new DatabaseManager(':memory:');
    const repo = new AcademicRepository(dbManager);

    expect(repo.getSettings().useDemoData).toBe(false);

    // 1. Add manual weekly class, exam, and grade
    const manualClass = repo.upsertWeeklyClass({
      courseCode: 'CSC10004',
      courseName: 'Cấu trúc dữ liệu và giải thuật',
      dayOfWeek: 2,
      startPeriod: 1,
      endPeriod: 3,
      startTime: '',
      endTime: '',
      room: 'I42',
      campus: 'CS1',
      semester: 'HK1 2026-2027',
    });
    expect(manualClass.id.startsWith('manual-cls-')).toBe(true);
    expect(manualClass.startTime).toBe('07:30');
    expect(manualClass.endTime).toBe('10:10');

    const manualExam = repo.upsertExamSchedule({
      courseCode: 'MTH00030',
      courseName: 'Đại số tuyến tính',
      examDate: '2026-12-22',
      startTime: '08:00',
      room: 'E101',
      campus: 'CS2',
      examType: 'CUOI_KY',
    });
    expect(manualExam.id.startsWith('manual-ex-')).toBe(true);

    const tr = repo.upsertCourseGrade({
      semester: 'HK1 2026-2027',
      courseCode: 'CSC10004',
      courseName: 'Cấu trúc dữ liệu và giải thuật',
      credits: 4,
      score10: 9.0,
    });
    expect(tr.gpa4).toBe(4.0);
    expect(tr.totalCreditsEarned).toBe(4);
    expect(tr.semesterSummaries).toHaveLength(1);

    // 2. Portal sync replaces synced classes/exams/grades without wiping manual-* rows
    repo.replaceWeeklyClasses([
      {
        id: 'portal-cls-1',
        courseCode: 'PHY00001',
        courseName: 'Vật lý đại cương 1',
        dayOfWeek: 4,
        startPeriod: 6,
        endPeriod: 8,
        startTime: '12:30',
        endTime: '15:10',
        room: 'F201',
        campus: 'CS2',
        semester: 'HK1 2026-2027',
      },
    ]);
    repo.replaceExamSchedules([
      {
        id: 'portal-ex-1',
        courseCode: 'PHY00001',
        courseName: 'Vật lý đại cương 1',
        examDate: '2026-12-25',
        startTime: '13:30',
        room: 'I23',
        campus: 'CS1',
        examType: 'CUOI_KY',
      },
    ]);
    repo.replaceCourseGrades([
      {
        id: 'portal-gr-1',
        semester: 'HK1 2026-2027',
        courseCode: 'PHY00001',
        courseName: 'Vật lý đại cương 1',
        credits: 3,
        score10: 7.5,
        score4: 3.0,
        letterGrade: 'B',
        excludedFromGpa: false,
      },
    ]);

    expect(repo.getWeeklyClasses()).toHaveLength(2);
    expect(repo.getExamSchedules()).toHaveLength(2);
    expect(repo.getTranscriptOverview().courses).toHaveLength(2);

    expect(repo.clearSourceData('HCMUS_PORTAL')).toBe(3);
    expect(repo.getWeeklyClasses()[0].id).toBe(manualClass.id);
    expect(repo.getExamSchedules()[0].id).toBe(manualExam.id);
    expect(repo.getTranscriptOverview().courses[0].id).toMatch(/^manual-grade-/);

    // 3. Delete manual records individually
    repo.deleteWeeklyClass(manualClass.id);
    repo.deleteExamSchedule(manualExam.id);
    const afterDeleteGrade = repo.deleteCourseGrade(
      tr.courses.find((c) => c.id.startsWith('manual-grade-'))!.id,
    );
    expect(repo.getWeeklyClasses()).toHaveLength(0);
    expect(repo.getExamSchedules()).toHaveLength(0);
    expect(afterDeleteGrade.courses).toHaveLength(0);

    // 4. markAllItemsRead and deleteItem
    const saved = repo.upsertItem({
      externalId: 'manual-1',
      source: 'MANUAL',
      category: 'DEADLINE',
      title: 'Nộp báo cáo đồ án',
      rawContent: 'Nộp PDF lên Moodle',
      summary: 'Nộp PDF lên Moodle',
      publishedAt: '2026-12-08T09:00:00+07:00',
      deadlineAt: '2026-12-15T23:55:00+07:00',
      campus: 'CS2',
      attachmentNames: [],
      tags: ['Tự thêm'],
      priorityScore: 90,
      isRead: false,
      isPinned: false,
      isImportant: true,
      summarizedBy: 'LOCAL_HEURISTIC',
      contentHash: 'manual-1',
    });
    expect(repo.markAllItemsRead()).toBe(1);
    expect(repo.getItemById(saved.id)?.isRead).toBe(true);
    const now = Date.parse('2026-12-15T00:00:00+07:00');
    expect(repo.claimDeadlineReminders(now - 86400000)).toEqual([]);
    expect(repo.claimDeadlineReminders(now).map(i => i.id)).toEqual([saved.id]);
    expect(new AcademicRepository(dbManager).claimDeadlineReminders(now)).toEqual([]);
    expect(repo.getFeedItems({ upcoming: true, now })).toHaveLength(1);
    expect(repo.getFeedItems({ upcoming: true, now: now + 86400000 })).toEqual([]);
    expect(repo.purgeCachedItems('ALL_SYNCED')).toBe(0);
    expect(repo.getItemById(saved.id)).toBeDefined();
    repo.deleteItem(saved.id);
    expect(repo.getItemById(saved.id)).toBeUndefined();
  });

  it('exports valid RFC 5545 .ics calendar containing deadlines, exams, and weekly classes', () => {
    dbManager = new DatabaseManager(':memory:');
    const repo = new AcademicRepository(dbManager);

    const item = repo.upsertItem({
      externalId: 'ics-exp-1',
      source: 'MANUAL',
      category: 'DEADLINE',
      title: 'Đóng học phí HK1',
      rawContent: 'Thanh toán qua cổng học phí trường.',
      summary: 'Thanh toán qua cổng học phí trường.',
      publishedAt: '2026-12-08T08:00:00+07:00',
      deadlineAt: '2026-12-20T16:30:00+07:00',
      campus: 'CS1',
      attachmentNames: [],
      tags: ['Học phí'],
      priorityScore: 98,
      isRead: false,
      isPinned: false,
      isImportant: true,
      summarizedBy: 'LOCAL_HEURISTIC',
      contentHash: 'ics-exp-1',
    });
    const cls = repo.upsertWeeklyClass({
      courseCode: 'CSC13002',
      courseName: 'Nhập môn CNPM',
      dayOfWeek: 3,
      startPeriod: 1,
      endPeriod: 3,
      startTime: '07:30',
      endTime: '10:10',
      room: 'I41',
      campus: 'CS1',
      semester: 'HK1 2026-2027',
    });
    const exam = repo.upsertExamSchedule({
      courseCode: 'CSC13002',
      courseName: 'Nhập môn CNPM',
      examDate: '2026-12-28',
      startTime: '09:00',
      room: 'I22',
      campus: 'CS1',
      examType: 'CUOI_KY',
    });

    const { icsText, eventCount } = buildUstodateIcsCalendar({
      items: [item],
      classes: [cls],
      exams: [exam],
      anchorDate: new Date('2026-12-08T08:00:00+07:00'),
    });

    expect(eventCount).toBe(3);
    expect(icsText).toContain('BEGIN:VCALENDAR');
    expect(icsText).toContain('SUMMARY:Đóng học phí HK1');
    expect(icsText).toContain('RRULE:FREQ=WEEKLY;COUNT=15');
    expect(icsText).toContain('SUMMARY:[Cuối kỳ] CSC13002 - Nhập môn CNPM');
    expect(icsText).toContain('END:VCALENDAR');
  });
});
