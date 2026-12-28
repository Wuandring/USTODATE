import { createRequire } from 'node:module';
import type { BrowserWindow } from 'electron';

const nodeRequire = createRequire(import.meta.url);
const active = new Map<string, BrowserWindow>();

export const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

export function closeBackgroundWindow(partition: string): void {
  const win = active.get(partition);
  if (win && !win.isDestroyed()) win.destroy();
  active.delete(partition);
}

// Persistent cookies belong to the same partition as the explicit sign-in window.
// Only the temporary reader is destroyed after each sync.
export async function withBackgroundWindow<T>(
  partition: string,
  read: (win: BrowserWindow) => Promise<T>,
  lifetime = 60000,
): Promise<T> {
  const electron = nodeRequire('electron') as typeof import('electron');
  closeBackgroundWindow(partition);
  const win = new electron.BrowserWindow({
    show: false, width: 1200, height: 900, skipTaskbar: true,
    webPreferences: { partition, contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  active.set(partition, win);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const timer = setTimeout(() => {
    if (!win.isDestroyed()) win.destroy();
  }, lifetime);
  try {
    return await read(win);
  } finally {
    clearTimeout(timer);
    if (active.get(partition) === win) closeBackgroundWindow(partition);
  }
}

export async function loadPage(win: BrowserWindow, url: string, ms = 15000): Promise<void> {
  const timer = setTimeout(() => {
    if (!win.isDestroyed()) win.webContents.stop();
  }, ms);
  try {
    await win.loadURL(url);
  } finally {
    clearTimeout(timer);
  }
}

export async function readDom<T>(win: BrowserWindow, fn: () => T): Promise<T> {
  return win.webContents.executeJavaScript('(' + fn.toString() + ')()');
}
