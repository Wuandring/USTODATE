import * as cheerio from 'cheerio';
import type { RawAcademicItem } from '../../shared/types';
import { extractVietnameseDateIso } from '../pipeline/CampusExtractor';
import type { ConnectorSyncOutput, ISourceConnector } from './ISourceConnector';

function resolveAbsoluteUrl(href: string, baseUrl: string): string {
  if (!href || href.startsWith('http')) return href;
  try { return new URL(href, baseUrl).href; } catch { return ''; }
}

// The CTSV homepage renders its news client-side. Read the same public list.
export function parseCtsvNews(json: string): RawAcademicItem[] {
  let response: unknown;
  try { response = JSON.parse(json); } catch { return []; }
  if (!response || typeof response !== 'object' || !('data' in response)
      || !Array.isArray(response.data)) return [];
  const items: RawAcademicItem[] = [];
  for (const post of response.data.slice(0, 30)) {
    if (typeof post?.title !== 'string' || !post.title.trim()
        || typeof post.slug !== 'string' || !/^[a-z0-9_-]+$/i.test(post.slug)) continue;
    const href = 'https://ctsv.hcmus.edu.vn/news/' + post.slug;
    const $ = cheerio.load(typeof post.content === 'string' ? post.content : '');
    $('script,style').remove();
    $('br,p,li,tr').after(' ');
    const links = $('a[href]').toArray().map(el => $(el).attr('href'))
      .filter(url => url?.startsWith('https://')).slice(0, 8);
    const body = $('body').text().replace(/\s+/g, ' ').trim();
    items.push({
      externalId: 'ctsv-' + href, source: 'HCMUS_WEB', title: post.title.trim(),
      rawContent: [body.slice(0, 12000) || post.summary || post.title, ...links].join('\n'),
      senderEmail: 'congtacsinhvien@hcmus.edu.vn',
      publishedAt: Number.isFinite(Date.parse(post.createdAt)) ? post.createdAt : new Date().toISOString(),
      sourceUrl: href, tags: ['CTSV', 'HCMUS Web'],
    });
  }
  return items;
}

export function parseCtsvAnnouncementsHtml(
  html: string,
  baseUrl = 'https://ctsv.hcmus.edu.vn',
): RawAcademicItem[] {
  const $ = cheerio.load(html);
  const items: RawAcademicItem[] = [];
  const seenUrls = new Set<string>();

  const selectors = [
    'article',
    '.post',
    '.entry',
    '.news-item',
    '.jeg_post',
    '.td_module_wrap',
    'h2 a, h3 a',
  ];

  $(selectors.join(', ')).each((idx, el) => {
    const node = $(el);
    const linkEl = node.is('a')
      ? node
      : node.find('h2 a, h3 a, .entry-title a, a').first();
    const title = linkEl.text().trim() || node.find('h2, h3').first().text().trim();
    const href = resolveAbsoluteUrl(linkEl.attr('href')?.trim() ?? '', baseUrl);
    if (!title || title.length < 12) return;
    if (!href || seenUrls.has(href)) return;
    seenUrls.add(href);

    const snippet = node
      .find('p, .entry-content, .excerpt, .td-excerpt')
      .first()
      .text()
      .trim();
    const dateText = node
      .find('time, .date, .entry-date, .post-date')
      .first()
      .text()
      .trim();
    const publishedAt =
      extractVietnameseDateIso(dateText || snippet || title) ??
      new Date().toISOString();

    items.push({
      externalId: `ctsv-${href}`,
      source: 'HCMUS_WEB',
      title,
      rawContent: snippet || title,
      senderEmail: 'congtacsinhvien@hcmus.edu.vn',
      publishedAt,
      sourceUrl: href,
      tags: ['CTSV', 'HCMUS Web'],
    });
    if (items.length >= 20 || idx > 60) return false;
  });

  return items;
}

export function parseHcmusMainNewsHtml(
  html: string,
  baseUrl = 'https://hcmus.edu.vn',
): RawAcademicItem[] {
  const $ = cheerio.load(html);
  const items: RawAcademicItem[] = [];
  const seen = new Set<string>();

  $('article, .post, .news-item, .entry-title a, h2 a, h3 a, h4 a.vc_gitem-link, h6 a.vc_gitem-link').each((idx, el) => {
    const node = $(el);
    const linkEl = node.is('a') ? node : node.find('a').first();
    const title = linkEl.text().trim();
    const href = resolveAbsoluteUrl(linkEl.attr('href')?.trim() ?? '', baseUrl);
    if (!title || title.length < 15) return;
    if (!href || seen.has(href)) return;
    seen.add(href);

    const snippet = node.find('p, .excerpt, .summary').first().text().trim();
    const dateText = node.find('time, .date, .post-date').first().text().trim();
    const publishedAt =
      extractVietnameseDateIso(dateText || snippet || title) ??
      new Date().toISOString();

    items.push({
      externalId: `hcmusweb-${href}`,
      source: 'HCMUS_WEB',
      title,
      rawContent: snippet || title,
      senderEmail: 'pdt@hcmus.edu.vn',
      publishedAt,
      sourceUrl: href,
      tags: ['Trang chủ HCMUS'],
    });
    if (items.length >= 15 || idx > 60) return false;
  });

  return items;
}

export function parseFitNewsHtml(
  html: string,
  baseUrl = 'https://www.fit.hcmus.edu.vn',
): RawAcademicItem[] {
  const $ = cheerio.load(html);
  const items: RawAcademicItem[] = [];
  const seen = new Set<string>();

  $(
    'article, .news-list-item, .post-item, .article-item, .dnnPrimaryTitle, h3 a, h4 a, a[href*="tabid=292"], a[href*="tabid=36&"]',
  ).each((_idx, el) => {
    const node = $(el);
    const linkEl = node.is('a') ? node : node.find('a').first();
    const title = linkEl.text().trim();
    const href = resolveAbsoluteUrl(linkEl.attr('href')?.trim() ?? '', baseUrl);
    if (!title || title.length < 12) return;
    if (!href || seen.has(href)) return;
    seen.add(href);

    const snippet = node.find('p, .summary, .desc').first().text().trim();
    const dateText = node.find('time, .date, span').first().text().trim();
    const publishedAt =
      extractVietnameseDateIso(dateText || snippet || title) ??
      new Date().toISOString();

    items.push({
      externalId: `fitweb-${href}`,
      source: 'FIT_WEB',
      title,
      rawContent: snippet || title,
      senderEmail: 'fit@fit.hcmus.edu.vn',
      publishedAt,
      sourceUrl: href,
      tags: ['FIT Web', 'Khoa CNTT'],
    });
    if (items.length >= 20) return false;
  });

  return items;
}

export class HcmusWebFeedAdapter implements ISourceConnector {
  readonly source = 'HCMUS_WEB' as const;
  readonly label = 'Cổng Web Trường (HCMUS & CTSV)';

  constructor(
    private readonly includeFitNews: () => boolean = () => false,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  isConfigured(): boolean {
    return true; // Public official HCMUS web announcements require no credentials
  }

  fitConnector(enabled: () => boolean): ISourceConnector {
    return {
      source: 'FIT_WEB',
      label: 'Trang tin FIT',
      isConfigured: enabled,
      sync: async () => {
        const items = await this.fitNews();
        return items.length ? { items } : { items, notes: 'Chưa đọc được trang tin FIT. Moodle Khoa vẫn được kiểm tra riêng.' };
      },
    };
  }

  private async fitNews(): Promise<RawAcademicItem[]> {
    for (const url of ['https://www.fit.hcmus.edu.vn/vn/Default.aspx?tabid=36',
      'https://www.fit.hcmus.edu.vn/']) {
      const html = await this.fetchTextSafe(url);
      if (!html) continue;
      const items = parseFitNewsHtml(html, url);
      if (items.length) return items;
    }
    return [];
  }

  private async fetchTextSafe(url: string): Promise<string | null> {
    try {
      const res = await this.fetchImpl(url, {
        signal: AbortSignal.timeout(10_000),
        headers: {
          'User-Agent': 'USTODATE/1.0 (HCMUS Student Academic Assistant)',
        },
      });
      if (!res.ok) return null;
      return await res.text();
    } catch {
      return null;
    }
  }

  async sync(): Promise<ConnectorSyncOutput> {
    const includeFit = this.includeFitNews();
    const [ctsvJson, hcmusHtml, fit] = await Promise.all([
      this.fetchTextSafe('https://ctsv.hcmus.edu.vn/api/news/latest'),
      this.fetchTextSafe('https://hcmus.edu.vn/'),
      includeFit ? this.fitNews() : Promise.resolve([]),
    ]);

    const ctsv = parseCtsvNews(ctsvJson ?? '');
    if (!ctsv.length) {
      const html = await this.fetchTextSafe('https://ctsv.hcmus.edu.vn/');
      if (html) ctsv.push(...parseCtsvAnnouncementsHtml(html));
    }
    const school = hcmusHtml ? parseHcmusMainNewsHtml(hcmusHtml) : [];
    const items = [...ctsv, ...school, ...fit];
    const missing = [
      !ctsv.length && 'CTSV',
      !school.length && 'HCMUS',
      includeFit && !fit.length && 'FIT',
    ].filter(Boolean);
    return missing.length
      ? { items, notes: 'Chưa đọc được tin từ ' + missing.join(', ') + '. Thử Làm mới.' }
      : { items };
  }
}
