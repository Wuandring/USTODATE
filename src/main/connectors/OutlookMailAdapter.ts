import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, extname } from 'node:path';
import type { RawAcademicItem } from '../../shared/types';
import type { IngestionPipeline } from '../pipeline/IngestionPipeline';
import type { ConnectorSyncOutput, ISourceConnector } from './ISourceConnector';

const nodeRequire = createRequire(import.meta.url);

export interface OutlookScrapedEmail {
  externalId: string;
  subject: string;
  sender: string;
  bodyText: string;
  receivedAt: string;
}

function isOutlookMailUrl(url: string): boolean {
  return /outlook\.(office\.com|office365\.com|cloud\.microsoft|live\.com)\/mail/i.test(
    url,
  );
}

/**
 * Adapter for HCMUS Student Outlook (@student.hcmus.edu.vn) via isolated
 * Microsoft 365 session ('persist:hcmus-outlook') supporting 2FA across both
 * outlook.office.com and outlook.cloud.microsoft, plus reading-pane inspection
 * and direct .pdf/.docx/.xlsx/.eml file ingestion.
 */
export class OutlookMailAdapter implements ISourceConnector {
  readonly source = 'OUTLOOK' as const;
  readonly label = 'Outlook Sinh viên (@student.hcmus.edu.vn)';
  private sessionActive = false;

  constructor(
    private readonly pipeline: IngestionPipeline,
    private readonly getPersistedSession: () => boolean = () => false,
  ) {}

  isConfigured(): boolean {
    return this.sessionActive || this.getPersistedSession();
  }

  async sync(): Promise<ConnectorSyncOutput> {
    if (!this.isConfigured()) {
      return {
        items: [],
        notes: 'Bấm "Đăng nhập Outlook" để đồng bộ hộp thư 2FA của trường',
      };
    }

    if (!process.versions.electron) {
      return { items: [] };
    }

    try {
      const electron = nodeRequire('electron') as typeof import('electron');
      if (!electron?.BrowserWindow) return { items: [] };

      const hiddenWin = new electron.BrowserWindow({
        show: false,
        width: 960,
        height: 680,
        webPreferences: {
          partition: 'persist:hcmus-outlook',
          contextIsolation: true,
          nodeIntegration: false,
        },
      });

      try {
        await hiddenWin.loadURL('https://outlook.office.com/mail/');
        await new Promise((r) => setTimeout(r, 4000));
        const scraped = await this.scrapeVisibleInbox(hiddenWin);
        const items: RawAcademicItem[] = scraped.map((m) => ({
          externalId: m.externalId,
          source: 'OUTLOOK',
          title: m.subject,
          rawContent: m.bodyText,
          senderEmail: m.sender,
          publishedAt: m.receivedAt,
          sourceUrl: hiddenWin.webContents.getURL() || 'https://outlook.office.com/mail/',
          tags: ['Outlook HCMUS'],
        }));
        return { items };
      } finally {
        if (!hiddenWin.isDestroyed()) hiddenWin.destroy();
      }
    } catch {
      return { items: [], notes: 'Cần đăng nhập lại phiên Outlook' };
    }
  }

  private async scrapeVisibleInbox(
    win: import('electron').BrowserWindow,
  ): Promise<OutlookScrapedEmail[]> {
    try {
      const rows = (await win.webContents.executeJavaScript(`
        (() => {
          const items = [];
          const nodes = document.querySelectorAll('[data-convid], [role="option"][aria-label]');
          nodes.forEach((el, idx) => {
            if (idx >= 25) return;
            const aria = el.getAttribute('aria-label') || el.innerText || '';
            const lines = aria.split(/\\r?\\n/).map(s => s.trim()).filter(Boolean);
            const sender = lines[0] || '';
            const subject = lines[1] || lines[0] || '';
            const preview = lines.slice(2).join(' ');
            const convId = el.getAttribute('data-convid') || ('owa-' + idx + '-' + subject.slice(0, 24));
            if (subject.length > 3) {
              items.push({
                externalId: convId,
                subject,
                sender,
                bodyText: preview || aria,
                receivedAt: new Date().toISOString()
              });
            }
          });

          // If an email is currently open in the reading pane, enrich or append its full body + links
          const bodyPane = document.querySelector(
            '[data-app-section="MailReadCompose"] [role="document"], #UniqueMessageBody, [aria-label*="Nội dung thư"], [aria-label*="Message body"]'
          );
          if (bodyPane) {
            const fullText = (bodyPane.innerText || '').trim();
            const links = Array.from(bodyPane.querySelectorAll('a[href]'))
              .map(a => a.href)
              .filter(h => /^https?:/i.test(h))
              .slice(0, 8)
              .join('\\n');
            const heading =
              document.querySelector('[role="main"] h1, [role="main"] [role="heading"]')?.textContent?.trim() ||
              '';
            const mergedBody = links ? fullText + '\\n\\nLinks:\\n' + links : fullText;
            if (fullText.length > 20) {
              const matched = items.find(i => heading && (i.subject.includes(heading) || heading.includes(i.subject)));
              if (matched) {
                matched.bodyText = mergedBody.slice(0, 6000);
              } else if (heading) {
                items.unshift({
                  externalId: 'owa-open-' + heading.slice(0, 30),
                  subject: heading,
                  sender: 'outlook@hcmus.edu.vn',
                  bodyText: mergedBody.slice(0, 6000),
                  receivedAt: new Date().toISOString()
                });
              }
            }
          }

          return items;
        })();
      `)) as OutlookScrapedEmail[];
      return Array.isArray(rows) ? rows : [];
    } catch {
      return [];
    }
  }

  async openInteractiveOutlookWindow(
    onSynced?: (count: number) => void,
  ): Promise<{ syncedCount: number; ok: boolean; message: string }> {
    const electron = nodeRequire('electron') as typeof import('electron');
    const win = new electron.BrowserWindow({
      width: 1180,
      height: 780,
      title: 'Đăng nhập Outlook HCMUS (@student.hcmus.edu.vn) — USTODATE',
      webPreferences: {
        partition: 'persist:hcmus-outlook',
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    await win.loadURL('https://outlook.office.com/mail/');

    return new Promise((resolve) => {
      let totalSynced = 0;
      let loggedInMailView = false;

      const scan = async () => {
        if (win.isDestroyed()) return;
        const url = win.webContents.getURL();
        if (!isOutlookMailUrl(url)) return;

        const emails = await this.scrapeVisibleInbox(win);
        if (emails.length > 0) {
          this.sessionActive = true;
          loggedInMailView = true;
          for (const mail of emails) {
            const ctx = await this.pipeline.ingest({
              externalId: mail.externalId,
              source: 'OUTLOOK',
              title: mail.subject,
              rawContent: mail.bodyText,
              senderEmail: mail.sender,
              publishedAt: mail.receivedAt,
              sourceUrl: url,
              tags: ['Outlook HCMUS'],
            });
            if (!ctx.shouldStop) totalSynced++;
          }
          onSynced?.(totalSynced);
          if (!win.isDestroyed()) {
            win.setTitle(
              `✓ Đã đồng bộ Outlook (${totalSynced} email mới) — Mở thư cần đọc kỹ rồi đóng cửa sổ`,
            );
          }
        }
      };

      const timer = setInterval(() => {
        void scan();
      }, 3500);

      win.on('closed', () => {
        clearInterval(timer);
        if (loggedInMailView) {
          resolve({
            ok: true,
            syncedCount: totalSynced,
            message:
              totalSynced > 0
                ? `Đã đồng bộ và tóm tắt ${totalSynced} email mới từ Outlook.`
                : 'Đã kết nối Outlook (hộp thư không có thông báo mới phù hợp bộ lọc).',
          });
        } else {
          resolve({
            ok: false,
            syncedCount: 0,
            message: 'Chưa vào tới hộp thư Outlook (@student.hcmus.edu.vn).',
          });
        }
      });
    });
  }

  /**
   * Lets the student drop any .pdf / .docx / .xlsx / .eml / .txt file onto
   * the Indie Study Desk to immediately parse, summarize, classify, and pin to calendar.
   */
  async ingestLocalFiles(filePaths: string[]): Promise<{
    processed: number;
    titles: string[];
  }> {
    const MAX_FILE_BYTES = 15 * 1024 * 1024;
    const titles: string[] = [];
    for (const filePath of filePaths) {
      if (!existsSync(filePath)) continue;
      const stat = statSync(filePath);
      if (!stat.isFile() || stat.size === 0 || stat.size > MAX_FILE_BYTES) {
        continue;
      }
      const fileName = basename(filePath);
      const ext = extname(fileName).toLowerCase();
      const buffer = readFileSync(filePath);
      const raw: RawAcademicItem = {
        externalId: `local-${fileName}-${buffer.length}`,
        source: 'OUTLOOK',
        title: fileName.replace(ext, '').replace(/[_-]+/g, ' '),
        rawContent:
          ext === '.eml' || ext === '.txt'
            ? buffer.toString('utf8').slice(0, 4000)
            : `Tài liệu thông báo đính kèm: ${fileName}`,
        senderEmail: 'local-import@hcmus.edu.vn',
        publishedAt: new Date().toISOString(),
        attachments: [{ fileName, content: buffer }],
        tags: ['File tóm tắt'],
      };
      const result = await this.pipeline.ingest(raw);
      if (result.persistedItem) {
        titles.push(result.persistedItem.title);
      }
    }
    return { processed: titles.length, titles };
  }
}
