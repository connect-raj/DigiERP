/**
 * Normalizes a firm name or customer alias for uniqueness matching and search.
 * Must stay identical to the PostgreSQL backfill expression:
 *   lower(regexp_replace(btrim(normalize(s, NFKC)), '\s+', ' ', 'g'))
 * Punctuation is intentionally preserved.
 */
export function normalizeName(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}
