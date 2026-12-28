import { afterEach, describe, expect, it } from 'vitest';
import { SyncCoordinator } from '../../src/main/connectors/SyncCoordinator';
import { upcomingAgenda } from '../../src/renderer/lib/upcoming';
import { FbExtensionBridgeAdapter } from '../../src/main/connectors/FbExtensionBridgeAdapter';
import {
  HcmusMoodleAdapter,
  parseMoodleIcsCalendar,
} from '../../src/main/connectors/HcmusMoodleAdapter';
import { resolveMoodleDeadlineEpochSec } from '../../src/main/connectors/moodleEventUtils';
import {
  parsePortalExamsHtml,
  parsePortalGradesHtml,
  parsePortalTimetableHtml,
} from '../../src/main/connectors/HcmusPortalAdapter';
import { DomainEventBus } from '../../src/main/events/DomainEventBus';
import { AttachmentParserRegistry } from '../../src/main/pipeline/AttachmentParsers';
import {
  extractEventAndDeadlineDates,
  extractVietnameseDateIso,
} from '../../src/main/pipeline/CampusExtractor';
import { IngestionPipeline } from '../../src/main/pipeline/IngestionPipeline';
import { LocalHeuristicStrategy } from '../../src/main/pipeline/SummarizerStrategies';
import { AcademicRepository } from '../../src/main/storage/AcademicRepository';
import { DatabaseManager } from '../../src/main/storage/DatabaseManager';
import { DEFAULT_FILTER_RULE } from '../../src/main/storage/FilterSpecification';

describe('Deadline Accuracy, Moodle accessexception Fallback & Portal/Extension Bridges', () => {
  let dbManager: DatabaseManager | null = null;
  let bridge: FbExtensionBridgeAdapter | null = null;

  afterEach(async () => {
    await bridge?.stop();
    bridge = null;
    dbManager?.close();
    dbManager = null;
  });

  it('keeps future read deadlines after partial Moodle scans and failed refreshes', async () => {
    dbManager = new DatabaseManager(':memory:');
    const repo = new AcademicRepository(dbManager);
    const bus = new DomainEventBus();
    const pipeline = new IngestionPipeline(repo, bus, new LocalHeuristicStrategy(),
      new AttachmentParserRegistry(), () => DEFAULT_FILTER_RULE);
    bridge = new FbExtensionBridgeAdapter(pipeline, repo, () => 'test');
    const now = Date.now();
    const deadlineAt = new Date(now + 3600000).toISOString();
    const item = repo.upsertItem({
      externalId: 'a', source: 'HCMUS_MOODLE', title: 'Nộp bài', category: 'DEADLINE',
      deadlineAt, publishedAt: new Date(now).toISOString(), rawContent: '', summary: '',
      priorityScore: 10, isRead: true, isImportant: true, isPinned: false, campus: 'UNKNOWN',
      attachmentNames: [], tags: [], summarizedBy: 'LOCAL_HEURISTIC', contentHash: 'test',
    });
    let fail = false;
    const sync = new SyncCoordinator([{
      source: 'HCMUS_MOODLE', label: 'Trường', isConfigured: () => true,
      sync: async () => fail ? { items: [], notes: 'Hết phiên', skipReconcile: true } : { items: [] },
    }], pipeline, repo, bus, bridge, () => 0);
    const success = (await sync.syncAll()).connectors[0];
    expect(success.lastSyncedAt).toBeTruthy();
    fail = true;
    const failure = (await sync.syncAll()).connectors[0];
    expect(failure.lastError).toBe('Hết phiên');
    expect(failure.lastSyncedAt).toBe(success.lastSyncedAt);
    expect(repo.getItemById(item.id)).toBeDefined();
    const alerts = upcomingAgenda([
      { ...item, id: 'late', deadlineAt: new Date(now + 7200000).toISOString() },
      { ...item, id: 'past', deadlineAt: new Date(now - 1).toISOString() }, item,
    ], [], now);
    expect(alerts.map(a => a.key)).toEqual([item.id, 'late']);
    const reminders: string[] = [];
    bus.subscribe('URGENT_DEADLINE', e => reminders.push(e.item.id));
    repo.saveSettings({ ...repo.getSettings(), quietHoursEnabled: true,
      quietHoursStart: '00:00', quietHoursEnd: '23:59' });
    sync.checkDeadlines();
    expect(reminders).toEqual([]);
    repo.saveSettings({ ...repo.getSettings(), quietHoursEnabled: false });
    sync.checkDeadlines();
    sync.checkDeadlines();
    expect(reminders).toEqual([item.id]);
  });

  it('extracts accurate Vietnamese deadline times, time-before-date, and end dates of ranges', () => {
    const ref = new Date('2026-12-07T10:00:00+07:00');

    // Time before date with 'g' separator: "trước 23g59 ngày 15/12/2026"
    const res1 = extractEventAndDeadlineDates(
      'Sinh viên nộp bài trước 23g59 ngày 15/12/2026 trên hệ thống.',
      ref,
    );
    expect(res1.deadlineAt).toBe('2026-12-15T23:59:00+07:00');

    // Date range: "từ ngày 01/12/2026 đến hết ngày 15/12/2026" must pick 15/12 23:59, NOT 01/12!
    const res2 = extractEventAndDeadlineDates(
      'Thời gian đóng học phí: từ ngày 01/12/2026 đến hết ngày 15/12/2026.',
      ref,
    );
    expect(res2.deadlineAt).toBe('2026-12-15T23:59:00+07:00');

    // Deadline clause with no explicit clock time must default to 23:59 (not 08:00 morning)
    const res3 = extractEventAndDeadlineDates(
      'Hạn nộp báo cáo: ngày 18/12/2026.',
      ref,
    );
    expect(res3.deadlineAt).toBe('2026-12-18T23:59:00+07:00');

    // Vietnamese month-word format: "ngày 20 tháng 12 năm 2026"
    expect(
      extractVietnameseDateIso('Hạn đăng ký ngày 20 tháng 12 năm 2026', ref, {
        defaultHour: 23,
        defaultMinute: 59,
      }),
    ).toBe('2026-12-20T23:59:00+07:00');
  });

  it('preserves authoritative Moodle deadlineAt without leaking body open-dates onto wrong calendar days', async () => {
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

    const ingested = await pipeline.ingest({
      externalId: 'moodle-assign-99',
      source: 'FIT_MOODLE',
      title: '[CSC10008] Nộp Lab 04',
      rawContent: 'Bài tập mở từ ngày 01/12/2026, sinh viên nộp file ZIP đúng định dạng.',
      courseCode: 'CSC10008',
      publishedAt: '2026-12-01T08:00:00+07:00',
      deadlineAt: '2026-12-20T23:55:00+07:00',
      preDetectedCategory: 'DEADLINE',
    });

    expect(ingested.persistedItem?.deadlineAt).toBe('2026-12-20T23:55:00+07:00');
    expect(ingested.persistedItem?.eventStartAt).toBeUndefined();

    const cells = repo.getMonthCalendar(2026, 12);
    const dec01 = cells.find((c) => c.date === '2026-12-01');
    const dec20 = cells.find((c) => c.date === '2026-12-20');

    expect(dec01?.itemEntries.some((e) => e.item.externalId === 'moodle-assign-99')).toBe(
      false,
    );
    expect(
      dec20?.itemEntries.some(
        (e) =>
          e.item.externalId === 'moodle-assign-99' &&
          e.milestoneType === 'DEADLINE_MILESTONE',
      ),
    ).toBe(true);
  });

  it('handles Moodle accessexception by falling back to assignment/calendar probes or showing browser login hint', async () => {
    // Case A: get_site_info blocked by accessexception, but calendar endpoint works
    const partialAdapter = new HcmusMoodleAdapter(
      () => ({ token: 'restricted-token' }),
      async (input) => {
        const url = String(input);
        if (url.includes('core_webservice_get_site_info')) {
          return new Response(
            JSON.stringify({
              exception: 'webservice_access_exception',
              errorcode: 'accessexception',
              message: 'Truy cập lỗi kiểm soát',
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            courses: [
              {
                id: 1,
                shortname: 'CSC10008',
                fullname: 'Mạng máy tính',
                assignments: [
                  {
                    id: 77,
                    cmid: 100,
                    name: 'Lab 04',
                    duedate: 1797785700,
                    timemodified: 1796600000,
                  },
                ],
              },
            ],
            events: [],
          }),
          { status: 200 },
        );
      },
    );

    const okProbe = await partialAdapter.testConnection();
    expect(okProbe.ok).toBe(true);
    const synced = await partialAdapter.sync();
    expect(synced.items).toHaveLength(1);
    expect(synced.items[0].courseCode).toBe('CSC10008');

    // Case B: All endpoints blocked (e.g. RSS key pasted) -> helpful Vietnamese guidance
    const blockedAdapter = new HcmusMoodleAdapter(
      () => ({ token: 'rss-key' }),
      async () =>
        new Response(
          JSON.stringify({
            exception: 'webservice_access_exception',
            errorcode: 'accessexception',
            message: 'Truy cập lỗi kiểm soát',
          }),
          { status: 200 },
        ),
    );
    const failProbe = await blockedAdapter.testConnection();
    expect(failProbe.ok).toBe(false);
    expect(failProbe.message).toContain('RSS');
  });

  it('parses Portal tables with leading STT column and ingests Moodle/Tuition via localhost bridge', async () => {
    const tkbWithStt = `
      <table>
        <tr><td>1</td><td>CSC10004</td><td>Cấu trúc dữ liệu</td><td>Thứ 6</td><td>2-5</td><td>I42</td><td>CS1</td><td>TS. Khôi</td></tr>
      </table>
    `;
    const cls = parsePortalTimetableHtml(tkbWithStt);
    expect(cls).toHaveLength(1);
    expect(cls[0].courseCode).toBe('CSC10004');
    expect(cls[0].room).toBe('I42');

    const examWithStt = `
      <table>
        <tr><td>1</td><td>MTH00030</td><td>Đại số tuyến tính</td><td>19/12/2026</td><td>13:30</td><td>I23</td><td>CS1</td></tr>
      </table>
    `;
    const ex = parsePortalExamsHtml(examWithStt);
    expect(ex).toHaveLength(1);
    expect(ex[0].examDate).toBe('2026-12-19');

    const gradeWithStt = `
      <table>
        <tr><td>1</td><td>HK1 2025-2026</td><td>PHY00001</td><td>Vật lý 1</td><td>3</td><td>8.5</td></tr>
      </table>
    `;
    const gr = parsePortalGradesHtml(gradeWithStt);
    expect(gr).toHaveLength(1);
    expect(gr[0].courseCode).toBe('PHY00001');

    // Bridge ingest /api/ingest/moodle-events (skipping 'open' and 'gradingdue')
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
    bridge = new FbExtensionBridgeAdapter(pipeline, repo, () => 'pair-tok');
    const port = await bridge.start(0);

    const res = await fetch(`http://127.0.0.1:${port}/api/ingest/moodle-events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-USTODATE-Token': 'pair-tok',
      },
      body: JSON.stringify({
        baseUrl: 'https://courses.fit.hcmus.edu.vn',
        events: [
          {
            id: 1,
            name: 'Mở nộp Lab 1',
            eventtype: 'open',
            timesort: 1796800000,
          },
          {
            id: 2,
            name: 'Nộp Lab 1',
            eventtype: 'due',
            timesort: 1797267300,
            courseShortname: 'CSC10008',
          },
        ],
      }),
    });
    const body = (await res.json()) as { ok: boolean; imported: number };
    expect(body.ok).toBe(true);
    expect(body.imported).toBe(1);
  });

  it('deduplicates equivalent Moodle items across endpoints, resolves timeduration closing dates, updates hashes, and prunes stale rows', async () => {
    // 1. Duration window event from Moodle upcoming_view (opens Dec 1, duration 14 days -> closes Dec 15)
    const dec1 = Date.UTC(2026, 11, 1, 1, 0, 0) / 1000;
    const dueEpoch = resolveMoodleDeadlineEpochSec({
      timestart: dec1,
      timeduration: 14 * 86400,
      eventtype: 'close',
      name: 'Quiz 01',
    });
    expect(dueEpoch).toBe(dec1 + 14 * 86400);

    // 2. Article publish date metadata must not become a fake deadline
    expect(
      extractVietnameseDateIso('Ngày đăng: 02/12/2026 - Thông báo kiểm tra ĐRL toàn trường.'),
    ).toBeUndefined();

    // 3. Same assignment from REST, calendar event ('is due'), and .ics -> stays 1 row & updates deadlineAt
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

    await pipeline.ingest({
      externalId: 'fit_moodle-cm-assign-501',
      source: 'FIT_MOODLE',
      title: '[CSC10008] Lab 03',
      rawContent: 'Nộp bài Lab 03',
      courseCode: 'CSC10008',
      publishedAt: '2026-12-01T08:00:00+07:00',
      deadlineAt: '2026-12-10T23:55:00+07:00',
      sourceUrl: 'https://courses.fit.hcmus.edu.vn/mod/assign/view.php?id=501',
      preDetectedCategory: 'DEADLINE',
    });

    await pipeline.ingest({
      externalId: 'fit_moodle-key-csc10008-lab-03',
      source: 'FIT_MOODLE',
      title: '[CSC10008] Lab 03 is due',
      rawContent: 'Nộp bài Lab 03',
      courseCode: 'CSC10008',
      publishedAt: '2026-12-01T08:00:00+07:00',
      deadlineAt: '2026-12-12T23:55:00+07:00', // Lecturer extended deadline!
      preDetectedCategory: 'DEADLINE',
    });

    const icsItems = parseMoodleIcsCalendar(
      [
        'BEGIN:VCALENDAR',
        'BEGIN:VEVENT',
        'UID:999@courses.fit.hcmus.edu.vn',
        'SUMMARY:Lab 03 tới hạn',
        'CATEGORIES:CSC10008',
        'DTSTART:20261212T165500Z',
        'DTEND:20261212T165500Z',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n'),
      'https://courses.fit.hcmus.edu.vn',
      'FIT_MOODLE',
    );
    await pipeline.ingestMany(icsItems);

    const fitItems = repo.getFeedItems({ limit: 20 });
    expect(fitItems).toHaveLength(1);
    expect(fitItems[0].deadlineAt).toBe('2026-12-12T16:55:00.000Z');

    // 4. Stale cleanup: DOM duplicate + expired purge + channel disconnect wipe
    repo.upsertItem({
      externalId: 'fit_moodle-web-dom-old',
      source: 'FIT_MOODLE',
      category: 'DEADLINE',
      title: 'Old DOM Item',
      rawContent: 'Old',
      summary: 'Old',
      publishedAt: '2025-01-01T00:00:00Z',
      deadlineAt: '2025-01-02T23:55:00Z',
      campus: 'ONLINE',
      attachmentNames: [],
      tags: [],
      priorityScore: 80,
      isRead: false,
      isPinned: false,
      isImportant: true,
      summarizedBy: 'LOCAL_HEURISTIC',
      contentHash: 'old-dom-1',
    });
    expect(repo.cleanupLegacyDuplicateItems()).toBe(1);
    expect(repo.clearSourceData('FIT_MOODLE')).toBe(1);
    expect(repo.countItems()).toBe(0);
  });

  it('merges cross-source HCMUS_MOODLE & FIT_MOODLE duplicates, decodes =&gt; HTML entities, and keeps distinct cmids separate', async () => {
    dbManager = new DatabaseManager(':memory:');
    const repo = new AcademicRepository(dbManager);

    // 1. Exact screenshot regression: legacy HCMUS_MOODLE row + richer FIT_MOODLE row
    dbManager.db
      .prepare(
        `INSERT INTO academic_items (
          id, external_id, source, category, title, raw_content, summary,
          course_code, published_at, deadline_at, campus, source_url,
          attachment_names, tags, priority_score, is_read, is_pinned, is_important,
          summarized_by, content_hash, is_demo, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        'legacy-hcmus-1',
        'hcmus_moodle-key-cq2627hk1-csc13002-cntn2024-template3',
        'HCMUS_MOODLE',
        'DEADLINE',
        '[CQ2627HK1_CSC13002_CNTN2024] Template3 + App Demo (GroupID.zip) =&gt; Due Date: Presentation Day tới hạn',
        'Template3 + App Demo (GroupID.zip) =&gt; Due Date: Presentation Day tới hạn',
        'Template3 + App Demo (GroupID.zip) =&gt; Due Date: Presentation Day tới hạn',
        'CQ2627HK1_CSC13002_CNTN2024',
        '2026-12-01T00:00:00+07:00',
        '2026-12-13T00:00:00+07:00',
        'UNKNOWN',
        'https://courses.hcmus.edu.vn',
        '[]',
        '["Moodle Trường"]',
        88,
        0,
        0,
        1,
        'LOCAL_HEURISTIC',
        'hash-legacy-1',
        0,
        '2026-12-01T00:00:00Z',
        '2026-12-01T00:00:00Z',
      );

    dbManager.db
      .prepare(
        `INSERT INTO academic_items (
          id, external_id, source, category, title, raw_content, summary,
          course_code, published_at, deadline_at, campus, source_url,
          attachment_names, tags, priority_score, is_read, is_pinned, is_important,
          summarized_by, content_hash, is_demo, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        'legacy-fit-1',
        'fit_moodle-cm-assign-888',
        'FIT_MOODLE',
        'DEADLINE',
        '[CQ2627HK1_CSC13002_CNTN2024] Template3 + App Demo (GroupID.zip) =&gt; Due Date: Presentation Day',
        'Bài tập môn Nhập môn công nghệ phần mềm - CNTN2024',
        'Bài tập môn Nhập môn công nghệ phần mềm - CNTN2024',
        'CQ2627HK1_CSC13002_CNTN2024',
        '2026-12-01T00:00:00+07:00',
        '2026-12-13T00:00:00+07:00',
        'UNKNOWN',
        'https://courses.fit.hcmus.edu.vn/mod/assign/view.php?id=888',
        '[]',
        '["Moodle Khoa CNTT"]',
        88,
        0,
        0,
        1,
        'LOCAL_HEURISTIC',
        'hash-legacy-2',
        0,
        '2026-12-02T00:00:00Z',
        '2026-12-02T00:00:00Z',
      );

    expect(repo.cleanupLegacyDuplicateItems()).toBe(1);
    const mergedFeed = repo.getFeedItems({ limit: 20 });
    expect(mergedFeed).toHaveLength(1);
    expect(mergedFeed[0].source).toBe('FIT_MOODLE');
    expect(mergedFeed[0].title).toBe(
      '[CQ2627HK1_CSC13002_CNTN2024] Template3 + App Demo (GroupID.zip) => Due Date: Presentation Day',
    );
    expect(mergedFeed[0].summary).toBe(
      'Bài tập môn Nhập môn công nghệ phần mềm - CNTN2024',
    );
    expect(mergedFeed[0].sourceUrl).toBe(
      'https://courses.fit.hcmus.edu.vn/mod/assign/view.php?id=888',
    );

    // 2. Cross-Moodle & dual-method live pipeline test (.ics + FIT assignment + Extension bridge -> 1 row)
    repo.clearSourceData('FIT_MOODLE');
    const bus = new DomainEventBus();
    const pipeline = new IngestionPipeline(
      repo,
      bus,
      new LocalHeuristicStrategy(),
      new AttachmentParserRegistry(),
      () => DEFAULT_FILTER_RULE,
    );

    const icsText = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'UID:ics-888@courses.hcmus.edu.vn',
      'SUMMARY:Template3 + App Demo (GroupID.zip) =&gt; Due Date: Presentation Day tới hạn',
      'CATEGORIES:CQ2627HK1_CSC13002_CNTN2024',
      'DTSTART:20261212T170000Z',
      'DTEND:20261212T170000Z',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    // Simulate general Moodle .ics returning a shared event first
    const generalAdapter = new HcmusMoodleAdapter(
      () => ({ icsUrl: 'https://courses.hcmus.edu.vn/calendar/export_execute.php' }),
      async () => new Response(icsText, { status: 200 }),
    );
    const icsOut = await generalAdapter.sync();
    await pipeline.ingestMany(icsOut.items);

    // Next, FIT Moodle REST assignment arrives with /mod/assign/view.php?id=888 and rich summary
    await pipeline.ingest({
      externalId: 'fit_moodle-cm-assign-888',
      source: 'FIT_MOODLE',
      title: '[CQ2627HK1_CSC13002_CNTN2024] Template3 + App Demo (GroupID.zip) =&gt; Due Date: Presentation Day',
      rawContent: 'Bài tập môn Nhập môn công nghệ phần mềm - CNTN2024',
      courseCode: 'CQ2627HK1_CSC13002_CNTN2024',
      publishedAt: '2026-12-02T00:00:00Z',
      deadlineAt: '2026-12-13T00:00:00+07:00',
      sourceUrl: 'https://courses.fit.hcmus.edu.vn/mod/assign/view.php?id=888',
      preDetectedCategory: 'DEADLINE',
    });

    // Next, browser extension bridge pushes the same event without URL or with action URL
    bridge = new FbExtensionBridgeAdapter(pipeline, repo, () => 'pair-tok');
    const port = await bridge.start(0);
    await fetch(`http://127.0.0.1:${port}/api/ingest/moodle-events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-USTODATE-Token': 'pair-tok',
      },
      body: JSON.stringify({
        baseUrl: 'https://courses.fit.hcmus.edu.vn',
        events: [
          {
            id: 9001,
            name: 'Template3 + App Demo (GroupID.zip) =&gt; Due Date: Presentation Day tới hạn',
            eventtype: 'due',
            timesort: 1797094800,
            url: 'https://courses.fit.hcmus.edu.vn/mod/assign/view.php?id=888',
            courseShortname: 'CSC13002',
          },
        ],
      }),
    });

    const afterLive = repo.getFeedItems({ limit: 20 });
    expect(afterLive).toHaveLength(1);
    expect(afterLive[0].source).toBe('FIT_MOODLE');
    expect(afterLive[0].sourceUrl).toBe(
      'https://courses.fit.hcmus.edu.vn/mod/assign/view.php?id=888',
    );

    // 3. Distinct cmid safety test: same course & title ("Quiz") with different cmids stay 2 rows
    await pipeline.ingest({
      externalId: 'fit_moodle-cm-quiz-101',
      source: 'FIT_MOODLE',
      title: '[CQ2627HK1_CSC13002_CNTN2024] Quiz',
      rawContent: 'Quiz tuần 1',
      courseCode: 'CQ2627HK1_CSC13002_CNTN2024',
      publishedAt: '2026-12-03T00:00:00Z',
      deadlineAt: '2026-12-14T23:55:00+07:00',
      sourceUrl: 'https://courses.fit.hcmus.edu.vn/mod/quiz/view.php?id=101',
      preDetectedCategory: 'DEADLINE',
    });
    await pipeline.ingest({
      externalId: 'fit_moodle-cm-quiz-202',
      source: 'FIT_MOODLE',
      title: '[CQ2627HK1_CSC13002_CNTN2024] Quiz',
      rawContent: 'Quiz tuần 2',
      courseCode: 'CQ2627HK1_CSC13002_CNTN2024',
      publishedAt: '2026-12-03T00:00:00Z',
      deadlineAt: '2026-12-21T23:55:00+07:00',
      sourceUrl: 'https://courses.fit.hcmus.edu.vn/mod/quiz/view.php?id=202',
      preDetectedCategory: 'DEADLINE',
    });

    expect(repo.getFeedItems({ limit: 20 })).toHaveLength(3);
  });
});
