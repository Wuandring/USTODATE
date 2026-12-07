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

interface ExtractedPostInfo {
  externalId: string;
  author: string;
  authorRole: 'ADMIN' | 'MODERATOR' | 'MEMBER' | 'ANONYMOUS';
  isPinnedOrFeatured: boolean;
  content: string;
  postUrl: string;
}

function detectAuthorRoleAndPin(article: Element, authorText: string): {
  authorRole: ExtractedPostInfo['authorRole'];
  isPinnedOrFeatured: boolean;
} {
  const headerText = normalizeText(
    Array.from(article.querySelectorAll('span, div'))
      .slice(0, 20)
      .map((n) => n.textContent ?? '')
      .join(' ') +
      ' ' +
      authorText,
  );

  let authorRole: ExtractedPostInfo['authorRole'] = 'MEMBER';
  if (
    headerText.includes('thanh vien an danh') ||
    headerText.includes('nguoi tham gia an danh') ||
    headerText.includes('anonymous')
  ) {
    authorRole = 'ANONYMOUS';
  } else if (
    headerText.includes('quan tri vien') ||
    /\badmin\b/.test(headerText)
  ) {
    authorRole = 'ADMIN';
  } else if (
    headerText.includes('nguoi kiem duyet') ||
    /\bmoderator\b/.test(headerText)
  ) {
    authorRole = 'MODERATOR';
  }

  const isPinnedOrFeatured =
    headerText.includes('dang chu y') ||
    headerText.includes('da ghim') ||
    /\bfeatured\b/.test(headerText) ||
    /\bpinned\b/.test(headerText);

  return { authorRole, isPinnedOrFeatured };
}

function extractPostInfo(article: Element): ExtractedPostInfo | null {
  const msgEl = article.querySelector('[data-ad-preview="message"]');
  let content = (msgEl?.textContent ?? '').trim();
  if (content.length < 30) {
    // Collect top-level text blocks inside post while ignoring comment reply boxes
    const chunks = Array.from(article.querySelectorAll('[dir="auto"]'))
      .filter((el) => !el.closest('form, [aria-label*="bình luận"], [aria-label*="comment"]'))
      .map((el) => el.textContent?.trim() ?? '')
      .filter((t) => t.length >= 12);
    content = Array.from(new Set(chunks)).join('\n');
  }
  if (content.length < 30) {
    content = (article.textContent ?? '').trim();
  }
  if (content.length < 30) return null;

  const linkEl = article.querySelector<HTMLAnchorElement>(
    'a[href*="/posts/"], a[href*="/permalink/"], a[href*="story_fbid"]',
  );
  const postUrl = linkEl?.href ?? window.location.href;
  const authorEl = article.querySelector('h2, h3, strong');
  const author = authorEl?.textContent?.trim() ?? 'Thành viên';
  const { authorRole, isPinnedOrFeatured } = detectAuthorRoleAndPin(article, author);

  return {
    externalId: quickHash(`${getCurrentGroupTitle()}|${content.slice(0, 140)}`),
    author,
    authorRole,
    isPinnedOrFeatured,
    content: content.slice(0, 3500),
    postUrl,
  };
}

function injectPinButton(article: Element, groupName: string): void {
  if (article.getAttribute('data-ustodate-bound') === '1') return;
  article.setAttribute('data-ustodate-bound', '1');

  const btn = document.createElement('button');
  btn.textContent = 'Ghim về USTODATE';
  btn.style.cssText =
    'margin:6px 0;padding:5px 10px;border:1.5px solid #1d3668;border-radius:5px;background:#fef0b8;color:#1b2d52;font-weight:700;font-size:12px;cursor:pointer;box-shadow:2px 2px 0 #cfc2ae;';

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    const info = extractPostInfo(article);
    if (!info) return;
    chrome.runtime.sendMessage(
      {
        type: 'PUSH_FB_POST',
        payload: { ...info, groupName, isManualPin: true },
      },
      (res) => {
        btn.textContent = res?.ok ? 'Đã lưu về lịch' : 'Chưa mở app USTODATE';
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
        payload: { ...info, groupName, isManualPin: false },
      });
    });
  });
}

setInterval(scanVisibleFeed, 4000);
