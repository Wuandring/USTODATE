import type {
  ConnectorStatus,
  SyncStatusOverview,
} from '../../shared/types';
import type { DomainEventBus } from '../events/DomainEventBus';
import type { IngestionPipeline } from '../pipeline/IngestionPipeline';
import type { AcademicRepository } from '../storage/AcademicRepository';
import type { FbExtensionBridgeAdapter } from './FbExtensionBridgeAdapter';
import type { ISourceConnector } from './ISourceConnector';

export class SyncCoordinator {
  private timer: NodeJS.Timeout | null = null;
  private reminders: NodeJS.Timeout | null = null;

  checkDeadlines(): void {
    if (this.isInQuietHours()) return;
    const now = Date.now();
    for (const item of this.repo.claimDeadlineReminders(now)) {
      this.eventBus.emit('URGENT_DEADLINE', {
        item, hoursRemaining: Math.ceil((Date.parse(item.deadlineAt!) - now) / 3600000),
      });
    }
  }

  private isSyncing = false;
  private pending = false;
  private retry: NodeJS.Timeout | null = null;

  requestSync(): void {
    if (this.isSyncing) {
      this.pending = true;
      return;
    }
    void this.syncAll().catch(err => console.warn('[Sync]', err));
  }

  constructor(
    private readonly connectors: ISourceConnector[],
    private readonly pipeline: IngestionPipeline,
    private readonly repo: AcademicRepository,
    private readonly eventBus: DomainEventBus,
    private readonly fbBridge: FbExtensionBridgeAdapter,
    private readonly getActiveWindowCount: () => number,
  ) {}

  private isInQuietHours(): boolean {
    const settings = this.repo.getSettings();
    if (!settings.quietHoursEnabled) return false;
    const now = new Date();
    const cur = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const start = settings.quietHoursStart;
    const end = settings.quietHoursEnd;
    if (start <= end) {
      return cur >= start && cur <= end;
    }
    return cur >= start || cur <= end;
  }

  startScheduler(): void {
    this.stopScheduler();
    this.checkDeadlines();
    this.reminders = setInterval(() => this.checkDeadlines(), 60_000);
    const settings = this.repo.getSettings();
    const intervalMs = Math.max(5, settings.syncIntervalMinutes) * 60_000;
    // Quiet hours suppress notifications, not retrieval.
    this.timer = setInterval(() => this.requestSync(), intervalMs);
  }

  stopScheduler(): void {
    this.pending = false;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    if (this.reminders) clearInterval(this.reminders);
    this.reminders = null;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  getOverview(): SyncStatusOverview {
    const saved = new Map(
      this.repo.getConnectorStatuses().map((s) => [s.source, s]),
    );
    const connectors: ConnectorStatus[] = this.connectors.map((c) => {
      const prev = saved.get(c.source);
      return {
        source: c.source,
        label: c.label,
        connected: c.isConfigured(),
        lastSyncedAt: prev?.lastSyncedAt,
        lastError: prev?.lastError,
        itemsSyncedLastRun: prev?.itemsSyncedLastRun ?? 0,
        cachedItemCount: this.repo.countNonDemoItemsBySource(c.source),
      };
    });

    // An extension ping does not prove that a group was read.
    return {
      isSyncing: this.isSyncing,
      connectors,
      extensionPort: this.fbBridge.getPort(),
      extensionConnectedRecently: this.fbBridge.wasConnectedRecently(),
      activeWindowCount: this.getActiveWindowCount(),
    };
  }

  async syncAll(retrying = false): Promise<SyncStatusOverview> {
    if (this.isSyncing) return this.getOverview();
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    this.isSyncing = true;
    this.eventBus.emit('SYNC_STATUS_CHANGED', this.getOverview());

    try {
      const saved = this.repo.getConnectorStatuses();
      for (const connector of this.connectors) {
        if (!connector.isConfigured()) continue;
        const previous = saved.find(s => s.source === connector.source);
        if (retrying && !previous?.lastError) continue;
        const lastSuccess = previous?.lastSyncedAt;
        try {
          const out = await connector.sync();
          if (!connector.isConfigured()) continue;
          if (out.academicChanges?.length) {
            this.eventBus.emit('PORTAL_UPDATED', { changes: out.academicChanges });
          }
          let newlySaved = out.importedRows ?? 0;
          if (out.items.length > 0) {
            let failedItems = 0;
            for (const item of out.items) {
              if (!connector.isConfigured()) break;
              try {
                const result = await this.pipeline.ingest(item);
                if (!result.shouldStop) newlySaved++;
              } catch {
                failedItems++;
              }
            }
            if (failedItems) {
              out.notes = [out.notes, 'Chưa lưu được ' + failedItems + ' mục.'].filter(Boolean).join(' ');
              out.skipReconcile = true;
            }
          }
          if (
            !out.skipReconcile &&
            connector.isConfigured() &&
            (connector.source === 'HCMUS_MOODLE' || connector.source === 'FIT_MOODLE')
          ) {
            this.repo.reconcileSourceItems(
              connector.source,
              out.items
                .filter((i) => i.source === connector.source)
                .map((i) => i.externalId),
            );
          }
          if (!connector.isConfigured()) continue;
          this.repo.saveConnectorStatus({
            source: connector.source,
            label: connector.label,
            connected: connector.isConfigured(),
            lastSyncedAt: out.notes ? lastSuccess : new Date().toISOString(),
            lastError: out.notes,
            itemsSyncedLastRun: newlySaved,
          });
        } catch (err) {
          if (!connector.isConfigured()) continue;
          this.repo.saveConnectorStatus({
            source: connector.source,
            label: connector.label,
            connected: connector.isConfigured(),
            lastSyncedAt: lastSuccess,
            lastError: err instanceof Error ? err.message : 'Lỗi đồng bộ',
            itemsSyncedLastRun: 0,
          });
        }
      }
    } finally {
      this.isSyncing = false;
      const overview = this.getOverview();
      this.eventBus.emit('SYNC_STATUS_CHANGED', overview);
      if (this.timer) this.checkDeadlines();
      if (retrying && !this.isInQuietHours()) {
        const labels = overview.connectors.filter(c => c.connected && c.lastError).map(c => c.label);
        const lastWarning = Number(this.repo.getMetaFlag('lastSyncWarning') ?? 0);
        if (labels.length && Date.now() - lastWarning >= 6 * 3600000) {
          this.eventBus.emit('SYNC_WARNING', { labels });
          this.repo.setMetaFlag('lastSyncWarning', String(Date.now()));
        }
      }
      if (this.pending) {
        this.pending = false;
        queueMicrotask(() => this.requestSync());
      } else if (this.timer && !retrying && overview.connectors.some(c => c.connected && c.lastError)) {
        this.retry = setTimeout(() => void this.syncAll(true).catch(err => console.warn('[Retry]', err)), 120000);
      }
    }

    return this.getOverview();
  }
}
