import { formatVietnamDateTimeShort } from '../../shared/date-utils';
import { Notification } from 'electron';
import { CATEGORY_LABELS_VI } from '../../shared/hcmus-constants';
import type { DomainEventBus } from '../events/DomainEventBus';

export class WindowsToastSubscriber {
  private unsubscribers: Array<() => void> = [];

  constructor(
    private readonly eventBus: DomainEventBus,
    private readonly onNotificationClick: (itemId: string) => void,
    private readonly isDemoSeedActive: () => boolean,
    private readonly isQuietHoursActive: () => boolean = () => false,
  ) {}

  start(): void {
    this.stop();

    this.unsubscribers.push(
      this.eventBus.subscribe('PORTAL_UPDATED', ({ changes }) => {
        if (!this.isQuietHoursActive()) this.showToast('Portal có cập nhật', changes.join(' • '), '');
      }),
      this.eventBus.subscribe('SYNC_WARNING', ({ labels }) => {
        if (!this.isQuietHoursActive()) {
          this.showToast('Có thể thiếu tin · Kiểm tra Cài đặt', labels.join(', '), '');
        }
      }),
      this.eventBus.subscribe('ITEM_INGESTED', ({ item, isNew }) => {
        if (
          !isNew ||
          !item.isImportant ||
          this.isDemoSeedActive() ||
          this.isQuietHoursActive()
        ) {
          return;
        }
        // The scheduler sends one dedicated reminder for imminent deadlines.
        const remaining = Date.parse(item.deadlineAt ?? '') - Date.now();
        if (remaining > 0 && remaining <= 86400000) return;
        const cat = CATEGORY_LABELS_VI[item.category] ?? item.category;
        const campus = item.campus !== 'UNKNOWN' ? ` · ${item.campus}` : '';
        this.showToast(
          `[${cat}${campus}] ${item.title}`,
          item.summary,
          item.id,
        );
      }),
      this.eventBus.subscribe('URGENT_DEADLINE', ({ item }) => {
        if (this.isDemoSeedActive() || this.isQuietHoursActive()) return;
        this.showToast(
          `Sắp hết hạn (${formatVietnamDateTimeShort(item.deadlineAt!)}): ${item.title}`,
          item.summary,
          item.id,
        );
      }),
      this.eventBus.subscribe(
        'CAMPUS_CONFLICT_DETECTED',
        ({ date, detail, triggerItem }) => {
          if (this.isDemoSeedActive() || this.isQuietHoursActive()) return;
          this.showToast(
            `Cảnh báo lịch ở 2 cơ sở (${date})`,
            detail,
            triggerItem.id,
          );
        },
      ),
    );
  }

  private showToast(title: string, body: string, itemId: string): void {
    try {
      if (!Notification.isSupported()) return;
      const notif = new Notification({ title, body: body.slice(0, 180) });
      notif.on('click', () => this.onNotificationClick(itemId));
      notif.show();
    } catch (err) {
      console.warn('[Toast] Notification skipped:', err);
    }
  }

  stop(): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];
  }
}
