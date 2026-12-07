import * as cheerio from 'cheerio';
import type { RawAcademicItem } from '../../shared/types';
import { extractVietnameseDateIso } from '../pipeline/CampusExtractor';
import type { ConnectorSyncOutput, ISourceConnector } from './ISourceConnector';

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

  const candidates = $(selectors.join(', '));
  candidates.each((idx, el) => {
    const node = $(el);
    const linkEl = node.is('a') ? node : node.find('h2 a, h3 a, .entry-title a, a').first();
    const title = linkEl.text().trim() || node.find('h2, h3').first().text().trim();
    let href = linkEl.attr('href')?.trim() ?? '';
    if (!title || title.length < 12) return;
    if (href && !href.startsWith('http')) {
      href = `${baseUrl.replace(/\/$/, '')}/${href.replace(/^\//, '')}`;
    }
    if (!href || seenUrls.has(href)) return;
    seenUrls.add(href);

    const snippet = node.find('p, .entry-content, .excerpt, .td-excerpt').first().text().trim();
    const dateText = node.find('time, .date, .entry-date, .post-date').first().text().trim();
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

export function parseFitNewsHtml(
  html: string,
  baseUrl = 'https://www.fit.hcmus.edu.vn',
): RawAcademicItem[] {
  const $ = cheerio.load(html);
  const items: RawAcademicItem[] = [];
  const seen = new Set<string>();

  $('article, .news-list-item, .post-item, .article-item, .dnnPrimaryTitle, h3 a, h4 a').each(
    (_idx, el) => {
      const node = $(el);
      const linkEl = node.is('a') ? node : node.find('a').first();
      const title = linkEl.text().trim();
      let href = linkEl.attr('href')?.trim() ?? '';
      if (!title || title.length < 12) return;
      if (href && !href.startsWith('http')) {
        href = `${baseUrl.replace(/\/$/, '')}/${href.replace(/^\//, '')}`;
      }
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
    },
  );

  return items;
}

export class HcmusWebFeedAdapter implements ISourceConnector {
  readonly source = 'HCMUS_WEB' as const;
  readonly label = 'Cổng Web Trường (CTSV & FIT)';

  constructor(
    private readonly getGeneralMoodleConfig?: () => {
      url?: string;
      token?: string;
    },
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  isConfigured(): boolean {
    return true; // Public official HCMUS feeds require no credentials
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

    const [ctsvHtml, fitHtml] = await Promise.all([
      this.fetchHtmlSafe('https://ctsv.hcmus.edu.vn/'),
      this.fetchHtmlSafe('https://www.fit.hcmus.edu.vn/vn/Default.aspx?tabid=36'),
    ]);

    if (ctsvHtml) {
      items.push(...parseCtsvAnnouncementsHtml(ctsvHtml));
    }
    if (fitHtml) {
      items.push(...parseFitNewsHtml(fitHtml));
    }

    // Optional general courses.hcmus.edu.vn Moodle REST token
    const gen = this.getGeneralMoodleConfig?.();
    if (gen?.token && gen.url) {
      try {
        const nowSec = Math.floor(Date.now() / 1000);
        const wsUrl = `${gen.url.replace(/\/$/, '')}/webservice/rest/server.php?wstoken=${encodeURIComponent(gen.token)}&wsfunction=core_calendar_get_action_events_by_timesort&moodlewsrestformat=json&timesortfrom=${nowSec - 86400}&timesortto=${nowSec + 45 * 86400}`;
        const res = await this.fetchImpl(wsUrl, { signal: AbortSignal.timeout(10_000) });
        if (res.ok) {
          const data = (await res.json()) as {
            events?: Array<{
              id: number;
              name: string;
              description?: string;
              timesort?: number;
              url?: string;
            }>;
          };
          for (const ev of data.events ?? []) {
            if (!ev.timesort) continue;
            const iso = new Date(ev.timesort * 1000).toISOString();
            items.push({
              externalId: `hcmus-moodle-${ev.id}`,
              source: 'HCMUS_WEB',
              title: `[Moodle Trường] ${ev.name}`,
              rawContent: (ev.description ?? ev.name).replace(/<[^>]+>/g, ' ').trim(),
              publishedAt: iso,
              deadlineAt: iso,
              sourceUrl: ev.url ?? gen.url,
              preDetectedCategory: 'DEADLINE',
              tags: ['Moodle Trường'],
            });
          }
        }
      } catch {
        // Non-fatal optional feed
      }
    }

    return { items };
  }
}
