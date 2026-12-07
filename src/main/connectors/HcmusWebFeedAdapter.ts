import * as cheerio from 'cheerio';
import type { RawAcademicItem } from '../../shared/types';
import { extractVietnameseDateIso } from '../pipeline/CampusExtractor';
import type { ConnectorSyncOutput, ISourceConnector } from './ISourceConnector';

function resolveAbsoluteUrl(href: string, baseUrl: string): string {
  if (!href || href.startsWith('http')) return href;
  return `${baseUrl.replace(/\/$/, '')}/${href.replace(/^\//, '')}`;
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

  $('article, .post, .news-item, .entry-title a, h2 a, h3 a').each((idx, el) => {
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
    'article, .news-list-item, .post-item, .article-item, .dnnPrimaryTitle, h3 a, h4 a',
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
      source: 'HCMUS_WEB',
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

  private async fetchHtmlSafe(url: string): Promise<string | null> {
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
    const items: RawAcademicItem[] = [];

    const [ctsvHtml, hcmusHtml, fitHtml] = await Promise.all([
      this.fetchHtmlSafe('https://ctsv.hcmus.edu.vn/'),
      this.fetchHtmlSafe('https://hcmus.edu.vn/'),
      this.includeFitNews()
        ? this.fetchHtmlSafe('https://www.fit.hcmus.edu.vn/vn/Default.aspx?tabid=36')
        : Promise.resolve(null),
    ]);

    if (ctsvHtml) {
      items.push(...parseCtsvAnnouncementsHtml(ctsvHtml));
    }
    if (hcmusHtml) {
      items.push(...parseHcmusMainNewsHtml(hcmusHtml));
    }
    if (fitHtml) {
      items.push(...parseFitNewsHtml(fitHtml));
    }

    return { items };
  }
}
