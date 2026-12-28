import { createRequire } from 'node:module';
import { facebookGroups } from '../../shared/facebook';
import type { RawAcademicItem, AppSettings } from '../../shared/types';
import { delay, loadPage, readDom, withBackgroundWindow } from './BackgroundWindow';
import type { ConnectorSyncOutput, ISourceConnector } from './ISourceConnector';

const nodeRequire = createRequire(import.meta.url);
const partition = 'persist:ustodate-facebook';

export function readGroupPage() {
  const group = document.querySelector('h1')?.textContent?.trim() ||
    document.title.replace(/\s*\|\s*Facebook.*$/i, '').trim();
  const posts = [];
  const articles = document.querySelectorAll('[role="article"], [role="feed"] > div');
  const seen = new Set<Element>();
  for (const article of articles) {
    const message = article.querySelector('[data-ad-preview="message"], [data-ad-comet-preview="message"]');
    const content = message?.textContent?.trim();
    if (!message || !content || content.length < 12 || seen.has(message) ||
        message.closest('form,[role="comment"]')) continue;
    seen.add(message);
    const author = article.querySelector('h2, h3, strong')?.textContent?.trim() || 'Thành viên';
    const header = (article.textContent ?? '').slice(0, 240);
    const link = article.querySelector<HTMLAnchorElement>('a[href*="/posts/"],a[href*="/permalink/"]');
    const url = link?.origin === location.origin && link.pathname.startsWith(location.pathname.replace(/\/$/, '') + '/')
      ? link.origin + link.pathname : location.origin + location.pathname;
    const role = /ẩn danh|anonymous/i.test(header) ? 'ANONYMOUS' as const
      : /quản trị viên|\badmin\b/i.test(header) ? 'ADMIN' as const
      : /kiểm duyệt|moderator/i.test(header) ? 'MODERATOR' as const : 'MEMBER' as const;
    posts.push({ content: content.slice(0, 3500), author, url, role,
      pinned: /đã ghim|đáng chú ý|featured|pinned/i.test(header) });
  }
  return { group, posts, login: !!document.querySelector('input[name="pass"],input[type="password"]') };
}

export function groupItems(page: ReturnType<typeof readGroupPage>): RawAcademicItem[] {
  // Match the Companion extension's identity so the same post is not alerted twice.
  return page.posts.map(post => {
    const text = page.group + '|' + post.content.slice(0, 140);
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return {
      source: 'FB_GROUP', externalId: 'fb-' + (hash >>> 0).toString(16),
      title: '[' + page.group + '] ' + post.content.slice(0, 72).replace(/\s+/g, ' '),
      rawContent: post.content, lecturerName: post.author, sourceUrl: post.url,
      publishedAt: new Date().toISOString(), tags: ['Group FB', page.group],
      fbMeta: { authorRole: post.role, isPinnedOrFeatured: post.pinned, isManualPin: false },
    };
  });
}

export class FacebookGroupAdapter implements ISourceConnector {
  readonly source = 'FB_GROUP' as const;
  readonly label = 'Nhóm Facebook';
  constructor(private readonly settings: () => AppSettings) {}

  isConfigured(): boolean {
    const s = this.settings();
    return !!s.facebookSessionConnected && facebookGroups(s.facebookGroupUrls ?? []).length > 0;
  }

  async signIn(): Promise<{ ok: boolean; message: string }> {
    const [url] = facebookGroups(this.settings().facebookGroupUrls ?? []);
    if (!url) return { ok: false, message: 'Nhập đường dẫn nhóm Facebook trước.' };
    const { BrowserWindow } = nodeRequire('electron') as typeof import('electron');
    const win = new BrowserWindow({
      width: 1100, height: 800, title: 'Đăng nhập Facebook',
      webPreferences: { partition, contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    return new Promise(resolve => {
      let ok = false;
      const timer = setInterval(async () => {
        if (win.isDestroyed() || ok) return;
        try {
          if (facebookGroups([win.webContents.getURL()])[0] !== url) return;
          const page = await readDom(win, readGroupPage);
          if (!page.login && page.posts.length && !win.isDestroyed()) {
            ok = true;
            win.setTitle('Đã đọc được nhóm · Đóng cửa sổ để bắt đầu đồng bộ');
          }
        } catch { /* Navigation during sign-in. */ }
      }, 1500);
      win.once('closed', () => {
        clearInterval(timer);
        resolve({ ok, message: ok ? 'Đã bật theo dõi nhóm.' : 'Chưa đọc được bài. Kiểm tra đăng nhập và quyền xem nhóm đầu tiên.' });
      });
      void loadPage(win, url, 30000).catch(() => {
        if (!win.isDestroyed()) win.setTitle('Không tải được nhóm · Kiểm tra lại kết nối');
      });
    });
  }

  async sync(): Promise<ConnectorSyncOutput> {
    if (!this.isConfigured()) return { items: [] };
    const urls = facebookGroups(this.settings().facebookGroupUrls ?? []);
    const items = new Map<string, RawAcademicItem>();
    const failed: string[] = [];
    for (const url of urls) {
      if (!this.isConfigured()) return { items: [] };
      let found = false;
      try {
        await withBackgroundWindow(partition, async win => {
          await loadPage(win, url);
          for (let n = 0; n < 10; n++) {
            await delay(1200);
            if (facebookGroups([win.webContents.getURL()])[0] !== url) break;
            const page = await readDom(win, readGroupPage);
            if (page.login) break;
            for (const post of groupItems(page)) {
              found = true;
              items.set(post.externalId, post);
            }
            if (found) {
              if (n >= 5) break;
              await readDom(win, () => window.scrollBy(0, innerHeight));
            }
          }
        }, 30000);
      } catch { found = false; }
      if (!found) failed.push(url.split('/')[4]);
    }
    return { items: [...items.values()], notes: failed.length
      ? 'Chưa đọc được nhóm ' + failed.join(', ') + '. Kiểm tra quyền xem, đường dẫn hoặc đăng nhập lại.'
      : undefined };
  }
}
