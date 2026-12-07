const seenHashes = new Set<string>();

function quickHash(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

function getCurrentGroupTitle(): string {
  const h1 = document.querySelector('h1');
  if (h1?.textContent?.trim()) return h1.textContent.trim();
  return document.title.replace(/\s*\|\s*Facebook.*$/i, '').trim() || 'HCMUS Facebook';
}

function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .toLowerCase();
}

function isPinnedGroup(groupTitle: string, pinnedList: string[]): boolean {
  const normTitle = normalizeText(groupTitle);
  return pinnedList.some((g) => normTitle.includes(normalizeText(g)));
}

function extractPostInfo(article: Element): {
  externalId: string;
  author: string;
  content: string;
  postUrl: string;
} | null {
  const msgEl =
    article.querySelector('[data-ad-preview="message"]') ??
    article.querySelector('[dir="auto"]');
  const content = (msgEl?.textContent ?? article.textContent ?? '').trim();
  if (content.length < 30) return null;

  const linkEl = article.querySelector<HTMLAnchorElement>(
    'a[href*="/posts/"], a[href*="/permalink/"], a[href*="story_fbid"]',
  );
  const postUrl = linkEl?.href ?? window.location.href;
  const authorEl = article.querySelector('h2, h3, strong');
  const author = authorEl?.textContent?.trim() ?? 'Ban tổ chức / Thành viên';

  return {
    externalId: quickHash(`${getCurrentGroupTitle()}|${content.slice(0, 140)}`),
    author,
    content: content.slice(0, 3500),
    postUrl,
  };
}

function injectPinButton(article: Element, groupName: string): void {
  if (article.getAttribute('data-ustodate-bound') === '1') return;
  article.setAttribute('data-ustodate-bound', '1');

  const btn = document.createElement('button');
  btn.textContent = '🌱 Ghim về USTODATE';
  btn.style.cssText =
    'margin:6px 0;padding:5px 10px;border:2px solid #243238;border-radius:10px;background:#fff2a6;color:#243238;font-weight:700;font-size:12px;cursor:pointer;box-shadow:0 2px 0 #243238;';

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    const info = extractPostInfo(article);
    if (!info) return;
    chrome.runtime.sendMessage(
      {
        type: 'PUSH_FB_POST',
        payload: { ...info, groupName },
      },
      (res) => {
        btn.textContent = res?.ok ? '✅ Đã gửi về bàn học!' : '⚠️ App chưa mở';
      },
    );
  });

  article.prepend(btn);
}

function scanVisibleFeed(): void {
  chrome.storage.local.get(['pinnedGroups'], (res) => {
    const pinned: string[] = Array.isArray(res.pinnedGroups)
      ? res.pinnedGroups
      : ['FIT', 'HCMUS', 'KHTN', 'CTSV'];
    const groupName = getCurrentGroupTitle();
    const autoSync = isPinnedGroup(groupName, pinned);

    const articles = document.querySelectorAll('[role="article"]');
    articles.forEach((article) => {
      injectPinButton(article, groupName);
      if (!autoSync) return;

      const info = extractPostInfo(article);
      if (!info || seenHashes.has(info.externalId)) return;
      seenHashes.add(info.externalId);

      chrome.runtime.sendMessage({
        type: 'PUSH_FB_POST',
        payload: { ...info, groupName },
      });
    });
  });
}

setInterval(scanVisibleFeed, 4000);
