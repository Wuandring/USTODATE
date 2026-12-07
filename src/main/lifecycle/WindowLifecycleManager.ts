import { BrowserWindow, type BrowserWindowConstructorOptions } from 'electron';
import { join } from 'node:path';
import { IPC_CHANNELS } from '../../shared/ipc-channels';
import type { DomainEventBus } from '../events/DomainEventBus';
import { createBrandNativeImage } from './brandIcon';

/**
 * Design Pattern #6: Lazy Initialization + Disposable Lifecycle ("Zero-Window Daemon")
 * Keeps ZERO BrowserWindows / Chromium Renderer processes in RAM while hidden in Tray.
 * On window close, detaches UI IPC listeners and destroys the BrowserWindow cleanly.
 */
export class WindowLifecycleManager {
  private mainWindow: BrowserWindow | null = null;
  private isQuitting = false;
  private uiSubscriptions: Array<() => void> = [];

  constructor(private readonly eventBus: DomainEventBus) {}

  setQuitting(val: boolean): void {
    this.isQuitting = val;
  }

  hasActiveWindow(): boolean {
    return this.mainWindow !== null && !this.mainWindow.isDestroyed();
  }

  getActiveWindowCount(): number {
    return this.hasActiveWindow() ? 1 : 0;
  }

  openMainDesk(focusItemId?: string, openQuickSearch = false): BrowserWindow {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      if (this.mainWindow.isMinimized()) this.mainWindow.restore();
      this.mainWindow.show();
      this.mainWindow.focus();
      if (focusItemId) {
        this.mainWindow.webContents.send(
          IPC_CHANNELS.FOCUS_ITEM_EVENT,
          focusItemId,
        );
      }
      if (openQuickSearch) {
        this.mainWindow.webContents.send(IPC_CHANNELS.OPEN_QUICK_SEARCH_EVENT);
      }
      return this.mainWindow;
    }

    const opts: BrowserWindowConstructorOptions = {
      width: 1280,
      height: 840,
      minWidth: 980,
      minHeight: 680,
      title: 'USTODATE — Bàn Học Thông Minh HCMUS',
      backgroundColor: '#F6EFE4',
      icon: createBrandNativeImage(32),
      autoHideMenuBar: true,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    };

    const win = new BrowserWindow(opts);
    this.mainWindow = win;

    // Subscribe UI IPC forwarding only while window is alive
    this.detachUiListeners();
    this.uiSubscriptions.push(
      this.eventBus.subscribe('ITEM_INGESTED', () => {
        if (this.hasActiveWindow()) {
          this.mainWindow!.webContents.send(IPC_CHANNELS.DOMAIN_UPDATED_EVENT);
        }
      }),
      this.eventBus.subscribe('TRANSCRIPT_UPDATED', () => {
        if (this.hasActiveWindow()) {
          this.mainWindow!.webContents.send(IPC_CHANNELS.DOMAIN_UPDATED_EVENT);
        }
      }),
      this.eventBus.subscribe('SYNC_STATUS_CHANGED', (status) => {
        if (this.hasActiveWindow()) {
          this.mainWindow!.webContents.send(
            IPC_CHANNELS.SYNC_STATUS_EVENT,
            status,
          );
        }
      }),
    );

    win.webContents.once('did-finish-load', () => {
      if (focusItemId && !win.isDestroyed()) {
        win.webContents.send(IPC_CHANNELS.FOCUS_ITEM_EVENT, focusItemId);
      }
      if (openQuickSearch && !win.isDestroyed()) {
        win.webContents.send(IPC_CHANNELS.OPEN_QUICK_SEARCH_EVENT);
      }
    });

    win.on('close', (event) => {
      if (!this.isQuitting) {
        // Dispose renderer entirely to drop RAM usage back to daemon baseline
        event.preventDefault();
        this.disposeWindow();
      }
    });

    win.on('closed', () => {
      this.detachUiListeners();
      this.mainWindow = null;
    });

    if (process.env.ELECTRON_RENDERER_URL) {
      void win.loadURL(process.env.ELECTRON_RENDERER_URL);
    } else {
      void win.loadFile(join(__dirname, '../renderer/index.html'));
    }

    return win;
  }

  openQuickSearch(): void {
    this.openMainDesk(undefined, true);
  }

  disposeWindow(): void {
    this.detachUiListeners();
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.destroy();
    }
    this.mainWindow = null;
  }

  private detachUiListeners(): void {
    for (const unsub of this.uiSubscriptions) {
      unsub();
    }
    this.uiSubscriptions = [];
  }
}
