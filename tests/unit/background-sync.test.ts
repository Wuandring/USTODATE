import { describe, expect, it, vi } from 'vitest';
import { facebookGroups } from '../../src/shared/facebook';
import { isOutlookMailUrl } from '../../src/main/connectors/OutlookMailAdapter';
import { isPortalUrl, parsePortalSnapshot, storePortalSnapshot } from '../../src/main/connectors/HcmusPortalAdapter';
import { HcmusWebFeedAdapter } from '../../src/main/connectors/HcmusWebFeedAdapter';
import { SyncCoordinator } from '../../src/main/connectors/SyncCoordinator';
import { DatabaseManager } from '../../src/main/storage/DatabaseManager';
import { AcademicRepository } from '../../src/main/storage/AcademicRepository';
import { DomainEventBus } from '../../src/main/events/DomainEventBus';
import { FbExtensionBridgeAdapter } from '../../src/main/connectors/FbExtensionBridgeAdapter';
import { IngestionPipeline } from '../../src/main/pipeline/IngestionPipeline';
import { LocalHeuristicStrategy } from '../../src/main/pipeline/SummarizerStrategies';
import { AttachmentParserRegistry } from '../../src/main/pipeline/AttachmentParsers';
import { DEFAULT_FILTER_RULE } from '../../src/main/storage/FilterSpecification';

describe('Desktop background readers', () => {
  it('only accepts selected Facebook group homes and trusted school or Outlook pages', () => {
    expect(facebookGroups(['https://m.facebook.com/groups/class.22?ref=abc',
      'https://www.facebook.com/groups/class.22/'])).toEqual(['https://www.facebook.com/groups/class.22/']);
    for (const link of ['https://facebook.com/groups/feed', 'https://evil.com/groups/class',
      'http://www.facebook.com/groups/class', 'https://facebook.com/groups/123/posts/456']) {
      expect(facebookGroups([link])).toEqual([]);
    }
    expect(isPortalUrl('https://student.hcmus.edu.vn/exams')).toBe(true);
    expect(isPortalUrl('https://example.org/student.hcmus.edu.vn')).toBe(false);
    expect(isOutlookMailUrl('https://outlook.cloud.microsoft/mail/inbox')).toBe(true);
    expect(isOutlookMailUrl('https://notoutlook.office.com/mail')).toBe(false);
  });

  it('keeps prior exams if Portal returns a subset and detects room changes once', () => {
    const db = new DatabaseManager(':memory:');
    try {
      const repo = new AcademicRepository(db);
      const exam = (code: string, room: string) => '<table><tr><td>' + code +
        '</td><td>Môn học</td><td>18/03/2028</td><td>08:00</td><td>' + room + '</td></tr></table>';
      const first = parsePortalSnapshot(exam('CSC10001', 'I01') + exam('MAT10002','I02'));
      expect(first.classes).toHaveLength(0);
      expect(first.grades).toHaveLength(0);
      storePortalSnapshot(repo, first);
      const partial = parsePortalSnapshot(exam('CSC10001', 'I04'));
      expect(storePortalSnapshot(repo, partial).retained).toContain('Lịch thi');
      expect(storePortalSnapshot(repo, partial).changes).toEqual([]);
      expect(repo.getExamSchedules().map(e => e.room).sort()).toEqual(['I02','I04']);
    } finally { db.close(); }
  });

  it('recognizes reordered Portal headers and does not invent an exam time', () => {
    const table = (time: string) => '<table><tr><th>STT</th><th>Tên môn</th><th>Mã HP</th><th>Phòng thi</th><th>Giờ thi</th><th>Ngày thi</th></tr>' +
      '<tr><td>1</td><td>Đồ họa</td><td>CSC10012</td><td>I12</td><td>' + time + '</td><td>01/04/2028</td></tr></table>';
    expect(parsePortalSnapshot(table('8h30')).exams[0]).toMatchObject({
      startTime: '08:30', room: 'I12', courseCode: 'CSC10012',
    });
    expect(parsePortalSnapshot(table('Chưa công bố')).exams).toHaveLength(0);
  });

  it('retains older unread messages outside the latest page', async () => {
    const db = new DatabaseManager(':memory:');
    try {
      const repo = new AcademicRepository(db);
      const pipeline = new IngestionPipeline(repo, new DomainEventBus(), new LocalHeuristicStrategy(),
        new AttachmentParserRegistry(), () => DEFAULT_FILTER_RULE);
      for (const day of ['01','02','03']) {
        await pipeline.ingest({ source: 'OUTLOOK', externalId: day, senderEmail: 'pdt@hcmus.edu.vn',
          publishedAt: '2027-01-' + day + 'T08:00:00Z', title: 'Thông báo học phí ' + day, rawContent: 'Học phí học kỳ này' });
      }
      expect(repo.getFeedItems({ limit: 1, includeUnread: true })).toHaveLength(3);
      repo.markAllItemsRead();
      expect(repo.getFeedItems({ limit: 1, includeUnread: true })).toHaveLength(1);
    } finally { db.close(); }
  });

  it('tries the FIT homepage when the first source is down', async () => {
    const adapter = new HcmusWebFeedAdapter(() => true, async url => String(url) === 'https://www.fit.hcmus.edu.vn/'
      ? new Response('<a href="/vn/Default.aspx?tabid=292&id=567">Thông báo đổi lịch thi học kỳ</a>')
      : new Response(null, { status: 503 }));
    const result = await adapter.fitConnector(() => true).sync();
    expect(result.items[0].source).toBe('FIT_WEB');
    expect(result.items[0].sourceUrl).toBe('https://www.fit.hcmus.edu.vn/vn/Default.aspx?tabid=292&id=567');
    expect(result.notes).toBeUndefined();
  });

  it('syncs in quiet hours, isolates failures and retries only the affected source', async () => {
    vi.useFakeTimers();
    const db = new DatabaseManager(':memory:');
    const repo = new AcademicRepository(db);
    repo.saveSettings({ ...repo.getSettings(), quietHoursEnabled: true,
      quietHoursStart: '00:00', quietHoursEnd: '23:59', syncIntervalMinutes: 10 });
    const bus = new DomainEventBus();
    const pipeline = new IngestionPipeline(repo, bus, new LocalHeuristicStrategy(),
      new AttachmentParserRegistry(), () => DEFAULT_FILTER_RULE);
    const portal = vi.fn().mockRejectedValueOnce(new Error('Hết phiên')).mockResolvedValue({ items: [] });
    const fb = vi.fn().mockResolvedValue({ items: [] });
    const sync = new SyncCoordinator([
      { source: 'HCMUS_PORTAL', label: 'Portal', isConfigured: () => true, sync: portal },
      { source: 'FB_GROUP', label: 'Groups', isConfigured: () => true, sync: fb },
    ], pipeline, repo, bus, new FbExtensionBridgeAdapter(pipeline, repo, () => 'test'), () => 0);
    try {
      sync.startScheduler();
      await vi.advanceTimersByTimeAsync(600000);
      expect(sync.getOverview().connectors[0].lastError).toBe('Hết phiên');
      await vi.advanceTimersByTimeAsync(120000);
      expect(portal).toHaveBeenCalledTimes(2);
      expect(fb).toHaveBeenCalledTimes(1);
      expect(sync.getOverview().connectors[0].lastError).toBeUndefined();
      sync.stopScheduler();
      await vi.advanceTimersByTimeAsync(600000);
      expect(portal).toHaveBeenCalledTimes(2);
    } finally {
      sync.stopScheduler();
      db.close();
      vi.useRealTimers();
    }
  });
});
