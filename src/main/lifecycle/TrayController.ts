import { app, Menu, nativeImage, Tray } from 'electron';
import { deflateSync } from 'node:zlib';
import type { AcademicRepository } from '../storage/AcademicRepository';

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createProgrammaticTrayIcon(): Electron.NativeImage {
  const size = 16;
  const raw = Buffer.alloc(size * (1 + size * 4));
  const r = size / 2;
  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      const dx = Math.abs(x - r + 0.5);
      const dy = Math.abs(y - r + 0.5);
      const border = Math.max(dx, dy) > r - 1.5;
      const sprout = (x - r) ** 2 + (y - r) ** 2 < 16;
      if (border) {
        raw[px] = 0x24;
        raw[px + 1] = 0x32;
        raw[px + 2] = 0x38;
        raw[px + 3] = 255;
      } else if (sprout) {
        raw[px] = 0x40;
        raw[px + 1] = 0x91;
        raw[px + 2] = 0x6c;
        raw[px + 3] = 255;
      } else {
        raw[px] = 0xff;
        raw[px + 1] = 0xf2;
        raw[px + 2] = 0xa6;
        raw[px + 3] = 255;
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', deflateSync(raw)),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
  return nativeImage.createFromBuffer(png);
}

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
    this.tray = new Tray(createProgrammaticTrayIcon());
    this.tray.setToolTip('USTODATE — Bàn học thông minh HCMUS');
    this.tray.on('click', () => this.actions.openDesk());
    this.refreshMenu();
  }

  refreshMenu(): void {
    if (!this.tray) return;
    const settings = this.repo.getSettings();
    const menu = Menu.buildFromTemplate([
      {
        label: '🌱 Mở Bàn Học USTODATE',
        click: () => this.actions.openDesk(),
      },
      {
        label: '🔍 Tìm kiếm nhanh (Ctrl+Shift+U)',
        click: () => this.actions.openQuickSearch(),
      },
      {
        label: '🔄 Đồng bộ tất cả kênh ngay',
        click: () => this.actions.syncAll(),
      },
      { type: 'separator' },
      {
        label: '🚀 Tự chạy ngầm khi bật Windows',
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
        label: '🚪 Thoát hoàn toàn',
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
    }
  } catch (err) {
    console.warn('[StartupSetting] Failed to apply login item settings:', err);
  }
}
