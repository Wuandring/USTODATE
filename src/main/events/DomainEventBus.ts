import type { SyncStatusOverview, UnifiedAcademicItem } from '../../shared/types';

export type DomainEvents = {
  PORTAL_UPDATED: { changes: string[] };
  SYNC_WARNING: { labels: string[] };
  ITEM_INGESTED: { item: UnifiedAcademicItem; isNew: boolean };
  URGENT_DEADLINE: { item: UnifiedAcademicItem; hoursRemaining: number };
  CAMPUS_CONFLICT_DETECTED: {
    date: string;
    detail: string;
    triggerItem: UnifiedAcademicItem;
  };
  SYNC_STATUS_CHANGED: SyncStatusOverview;
  TRANSCRIPT_UPDATED: { gpa4: number; gpa10: number; creditsEarned: number };
};

export type DomainEventName = keyof DomainEvents;
export type DomainListener<K extends DomainEventName> = (payload: DomainEvents[K]) => void;

/**
 * Design Pattern #5: Observer / Typed Event Bus
 * Decouples background sync & ingestion from Windows Toast notifications,
 * System Tray badge updates, and UI IPC forwarding (which unsubscribes on close).
 */
export class DomainEventBus {
  private listeners = new Map<DomainEventName, Set<DomainListener<never>>>();

  subscribe<K extends DomainEventName>(
    event: K,
    listener: DomainListener<K>,
  ): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as DomainListener<never>);

    return () => {
      set?.delete(listener as DomainListener<never>);
    };
  }

  emit<K extends DomainEventName>(event: K, payload: DomainEvents[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const listener of set) {
      try {
        (listener as DomainListener<K>)(payload);
      } catch (err) {
        console.error(`[DomainEventBus] Listener error on ${event}:`, err);
      }
    }
  }

  listenerCount(event: DomainEventName): number {
    return this.listeners.get(event)?.size ?? 0;
  }
}
