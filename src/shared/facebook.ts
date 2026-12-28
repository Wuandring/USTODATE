/** Accept group home links only. Discard tracking parameters and deep links. */
export function facebookGroups(lines: string[]): string[] {
  const groups = new Set<string>();
  for (const line of lines) {
    if (!line.trim()) continue;
    let url: URL;
    try { url = new URL(line.trim()); } catch { return []; }
    const id = url.pathname.match(/^\/groups\/([a-z0-9._-]+)\/?$/i)?.[1];
    if (!id || /^(feed|discover|joins|create|groups|yourgroups)$/i.test(id)
        || !['facebook.com', 'www.facebook.com', 'm.facebook.com'].includes(url.hostname)
        || url.protocol !== 'https:' || url.username || url.password || url.port) return [];
    groups.add('https://www.facebook.com/groups/' + id + '/');
  }
  return [...groups];
}
