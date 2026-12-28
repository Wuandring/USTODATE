import { afterEach, describe, expect, it } from 'vitest';
import { FbExtensionBridgeAdapter } from '../../src/main/connectors/FbExtensionBridgeAdapter';
import { DomainEventBus } from '../../src/main/events/DomainEventBus';
import { AttachmentParserRegistry } from '../../src/main/pipeline/AttachmentParsers';
import { IngestionPipeline } from '../../src/main/pipeline/IngestionPipeline';
import { LocalHeuristicStrategy } from '../../src/main/pipeline/SummarizerStrategies';
import { AcademicRepository } from '../../src/main/storage/AcademicRepository';
import { DatabaseManager } from '../../src/main/storage/DatabaseManager';
import { DEFAULT_FILTER_RULE } from '../../src/main/storage/FilterSpecification';

describe('FbExtensionBridgeAdapter HTTP Integration', () => {
  let dbManager: DatabaseManager | null = null;
  let bridge: FbExtensionBridgeAdapter | null = null;

  afterEach(async () => {
    await bridge?.stop();
    bridge = null;
    dbManager?.close();
    dbManager = null;
  });

  it('rejects missing token with 401 and ingests FB group posts into SQLite FTS5 when authorized', async () => {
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

    const token = 'test-secret-token-123';
    bridge = new FbExtensionBridgeAdapter(pipeline, repo, () => token);
    const port = await bridge.start(0); // ephemeral localhost port

    // 1. Health endpoint
    const url = `http://127.0.0.1:${port}/api/health`;
    for (const headers of [undefined, { 'X-USTODATE-Token': 'wrong' }]) {
      const rejected = await fetch(url, { headers });
      expect(rejected.status).toBe(401);
      expect(await rejected.json()).not.toHaveProperty('pinnedFbGroups');
      expect(bridge.wasConnectedRecently()).toBe(false);
    }
    const healthRes = await fetch(url, { headers: { 'X-USTODATE-Token': token } });
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as { ok: boolean; app: string };
    expect(healthJson.ok).toBe(true);
    expect(healthJson.app).toBe('USTODATE');
    expect(healthJson).not.toHaveProperty('pinnedFbGroups');
    expect(bridge.wasConnectedRecently()).toBe(true);

    // 2. Unauthorized POST must return 401
    const unauthRes = await fetch(`http://127.0.0.1:${port}/api/ingest/fb-post`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        externalId: 'post-1',
        groupName: 'FIT HCMUS',
        content: 'Test',
      }),
    });
    expect(unauthRes.status).toBe(401);

    // 3. Authorized FB post ingestion -> indexed in SQLite FTS5
    const events: string[] = [];
    bus.subscribe('ITEM_INGESTED', (e) => events.push(e.item.title));

    const okRes = await fetch(`http://127.0.0.1:${port}/api/ingest/fb-post`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-USTODATE-Token': token,
      },
      body: JSON.stringify({
        externalId: 'post-cd-999',
        groupName: 'Đoàn - Hội FIT HCMUS',
        author: 'Ban Học thuật FIT',
        content:
          'Mời các bạn tham gia Chuyên đề Bảo mật Web tổ chức tại CS2 Linh Trung ngày 15/12/2026. Đăng ký: https://forms.gle/websecCS2',
        postUrl: 'https://facebook.com/groups/fit/posts/999',
      }),
    });
    expect(okRes.status).toBe(200);
    const okJson = (await okRes.json()) as { ok: boolean; itemId?: string };
    expect(okJson.ok).toBe(true);
    expect(okJson.itemId).toBeTruthy();
    expect(events).toHaveLength(1);

    const hits = repo.searchItems({ query: 'bao mat cs2' });
    expect(hits).toHaveLength(1);
    expect(hits[0].item.category).toBe('CHUYEN_DE');
    expect(hits[0].item.campus).toBe('CS2');
    expect(hits[0].item.registrationUrl).toBe('https://forms.gle/websecCS2');
  });
});
