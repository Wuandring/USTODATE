import { SMART_SEARCH_SYNONYMS } from '../../shared/hcmus-constants';

/**
 * Strips Vietnamese diacritics (including đ/Đ) and lowercases text for fast,
 * accent-insensitive local FTS5 indexing and search.
 */
export function stripVietnameseAccents(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function normalizeForSearchIndex(input: string): string {
  const stripped = stripVietnameseAccents(input);
  return stripped
    .replace(/[^a-z0-9@._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildExpandedIndexText(parts: Array<string | undefined>): string {
  const base = normalizeForSearchIndex(parts.filter(Boolean).join(' '));
  const extraTokens = new Set<string>();

  for (const [abbr, expansions] of Object.entries(SMART_SEARCH_SYNONYMS)) {
    for (const exp of expansions) {
      if (base.includes(exp)) {
        extraTokens.add(abbr);
      }
    }
    if (new RegExp(`\\b${abbr}\\b`).test(base)) {
      for (const exp of expansions) {
        extraTokens.add(exp);
      }
    }
  }

  return extraTokens.size > 0 ? `${base} ${Array.from(extraTokens).join(' ')}` : base;
}

/**
 * Converts a user's free-form Vietnamese query (accented or unaccented, with shortcuts
 * like "drl", "cs2", "cd", "nvc") into a safe FTS5 MATCH expression.
 */
export function buildFtsMatchQuery(rawQuery: string): {
  ftsQuery: string;
  normalizedTokens: string[];
} {
  const cleaned = normalizeForSearchIndex(rawQuery);
  if (!cleaned) {
    return { ftsQuery: '', normalizedTokens: [] };
  }

  const tokens = cleaned.split(' ').filter((t) => t.length > 0);
  const clauses: string[] = [];
  const allMatchTerms = new Set<string>();

  for (const token of tokens) {
    allMatchTerms.add(token);
    const safeToken = token.replace(/["'*]/g, '');
    if (!safeToken) continue;

    const synonyms = SMART_SEARCH_SYNONYMS[safeToken];
    if (synonyms && synonyms.length > 0) {
      const groupTerms = [`"${safeToken}"*`];
      for (const syn of synonyms) {
        allMatchTerms.add(syn);
        const synWords = syn.split(' ').filter(Boolean);
        if (synWords.length === 1) {
          groupTerms.push(`"${synWords[0]}"*`);
        } else {
          groupTerms.push(`(${synWords.map((w) => `"${w}"*`).join(' AND ')})`);
        }
      }
      clauses.push(`(${groupTerms.join(' OR ')})`);
    } else {
      clauses.push(`"${safeToken}"*`);
    }
  }

  return {
    ftsQuery: clauses.join(' AND '),
    normalizedTokens: Array.from(allMatchTerms),
  };
}
