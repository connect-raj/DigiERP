import { describe, it, expect } from 'vitest';
import { normalizeName } from './normalize';

/**
 * NOTE: Live PostgreSQL parity check could not run in this environment (Neon DB unreachable: P1001).
 * To verify JS <-> SQL parity on PostgreSQL 13+, run:
 *
 *   SELECT
 *     s,
 *     lower(regexp_replace(btrim(normalize(s, NFKC)), '\s+', ' ', 'g')) AS sql_key
 *   FROM unnest(ARRAY[
 *     'Acme  Prints',
 *     '  Acme\t\nPrints  ',
 *     'Ａｃｍｅ Ｐｒｉｎｔｓ',
 *     'A&B   Co. (Pvt.) Ltd.  ',
 *     'MiXeD CaSe   Name ',
 *     'Café   Décor'
 *   ]) AS s;
 *
 * Every sql_key must match the expected JS output asserted below.
 */
describe('normalizeName', () => {
  it('collapses repeated internal whitespace, trims ends, lowercases, and applies NFKC', () => {
    const cases: Array<[string, string]> = [
      ['Acme  Prints', 'acme prints'],
      ['  Acme\t\nPrints  ', 'acme prints'],
      ['Ａｃｍｅ Ｐｒｉｎｔｓ', 'acme prints'],
      ['A&B   Co. (Pvt.) Ltd.  ', 'a&b co. (pvt.) ltd.'],
      ['MiXeD CaSe   Name ', 'mixed case name'],
      ['Cafe\u0301   De\u0301cor', 'café décor'],
      ['  Full\u3000Width   Space  ', 'full width space'],
      ['Shree-Ganesh & Sons, Inc.', 'shree-ganesh & sons, inc.'],
    ];

    for (const [input, expected] of cases) {
      expect(normalizeName(input)).toBe(expected);
    }
  });
});
