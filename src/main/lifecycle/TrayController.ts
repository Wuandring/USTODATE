import { app, Menu, Tray } from 'electron';
import type { AcademicRepository } from '../storage/AcademicRepository';
import { createBrandNativeImage } from './brandIcon';

export class TrayController {
  private tray: Tray | null = null;

  constructor(
    private readonly repo: AcademicRepository,
    private readonly actions: {
      openDesk: () => void;
      openQuickSearch: () => void;
      syncAll: () => void;
      quitApp: () => void;
    },
  ) {}

  init(): void {
    if (this.tray) return;
    this.tray = new Tray(createBrandNativeImage(16));
    this.tray.setToolTip('USTODATE');
    this.tray.on('click', () => this.actions.openDesk());
    this.refreshMenu();
  }

  refreshMenu(): void {
    if (!this.tray) return;
    const settings = this.repo.getSettings();
    const menu = Menu.buildFromTemplate([
      {
        label: 'Mở USTODATE',
        click: () => this.actions.openDesk(),
      },
      {
        label: 'Tìm kiếm nhanh (Ctrl+Shift+U)',
        click: () => this.actions.openQuickSearch(),
      },
      {
        label: 'Cập nhật các kênh ngay',
        click: () => this.actions.syncAll(),
      },
      { type: 'separator' },
      {
        label: 'Tự chạy ngầm khi bật Windows',
        type: 'checkbox',
        checked: settings.openAtStartup,
        click: (menuItem) => {
          const next = menuItem.checked;
          const updated = { ...this.repo.getSettings(), openAtStartup: next };
          this.repo.saveSettings(updated);
          applyWindowsStartupSetting(next);
          this.refreshMenu();
        },
      },
      { type: 'separator' },
      {
        label: 'Thoát hoàn toàn',
        click: () => this.actions.quitApp(),
      },
    ]);
    this.tray.setContextMenu(menu);
  }

  destroy(): void {
    this.tray?.destroy();
    this.tray = null;
  }
}

export function applyWindowsStartupSetting(openAtStartup: boolean): void {
  try {
    if (process.platform === 'win32' && app.isPackaged) {
      app.setLoginItemSettings({
        openAtLogin: openAtStartup,
        args: ['--hidden'],
      });
    } else if (process.platform === 'win32') {
      app.setLoginItemSettings({
        openAtLogin: openAtStartup,
        path: process.execPath,
        args: [app.getAppPath(), '--hidden'],
      });
    } else if (process.platform === 'darwin') {
      app.setLoginItemSettings({
        openAtLogin: openAtStartup,
        openAsHidden: true,
        args: ['--hidden'],
      });
    }
  } catch (err) {
    console.warn('[StartupSetting] Failed to apply login item settings:', err);
  }
}
