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
  private isSyncing = false;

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
    const settings = this.repo.getSettings();
    const intervalMs = Math.max(5, settings.syncIntervalMinutes) * 60_000;
    this.timer = setInterval(() => {
      if (!this.isInQuietHours()) {
        void this.syncAll();
      }
    }, intervalMs);
  }

  stopScheduler(): void {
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
        connected: c.isConfigured() || Boolean(prev?.connected),
        lastSyncedAt: prev?.lastSyncedAt,
        lastError: prev?.lastError,
        itemsSyncedLastRun: prev?.itemsSyncedLastRun ?? 0,
        cachedItemCount: this.repo.countNonDemoItemsBySource(c.source),
      };
    });

    // Include FB Extension Bridge status
    connectors.push({
      source: 'FB_GROUP',
      label: 'Group & Page Facebook (Extension)',
      connected:
        this.fbBridge.wasConnectedRecently() || this.fbBridge.getIngestedCount() > 0,
      lastSyncedAt: this.fbBridge.wasConnectedRecently()
        ? new Date().toISOString()
        : undefined,
      itemsSyncedLastRun: this.fbBridge.getIngestedCount(),
      cachedItemCount: this.repo.countNonDemoItemsBySource('FB_GROUP'),
    });

    return {
      isSyncing: this.isSyncing,
      connectors,
      extensionPort: this.fbBridge.getPort(),
      extensionConnectedRecently: this.fbBridge.wasConnectedRecently(),
      activeWindowCount: this.getActiveWindowCount(),
    };
  }

  async syncAll(): Promise<SyncStatusOverview> {
    if (this.isSyncing) return this.getOverview();
    this.isSyncing = true;
    this.eventBus.emit('SYNC_STATUS_CHANGED', this.getOverview());

    try {
      for (const connector of this.connectors) {
        try {
          const out = await connector.sync();
          let newlySaved = 0;
          if (out.items.length > 0) {
            const results = await this.pipeline.ingestMany(out.items);
            newlySaved = results.filter((r) => !r.shouldStop).length;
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
          this.repo.saveConnectorStatus({
            source: connector.source,
            label: connector.label,
            connected: connector.isConfigured(),
            lastSyncedAt: new Date().toISOString(),
            lastError: out.notes && !connector.isConfigured() ? out.notes : undefined,
            itemsSyncedLastRun: newlySaved,
          });
        } catch (err) {
          this.repo.saveConnectorStatus({
            source: connector.source,
            label: connector.label,
            connected: connector.isConfigured(),
            lastSyncedAt: new Date().toISOString(),
            lastError: err instanceof Error ? err.message : 'Lỗi đồng bộ',
            itemsSyncedLastRun: 0,
          });
        }
      }
    } finally {
      this.isSyncing = false;
      const overview = this.getOverview();
      this.eventBus.emit('SYNC_STATUS_CHANGED', overview);
    }

    return this.getOverview();
  }
}
