import { describe, expect, it } from 'vitest';

import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';

/** Flattens a nested dictionary into dot-separated keys, e.g. `navbar.items.chat`. */
function flattenKeys(node: unknown, prefix = ''): string[] {
  if (typeof node !== 'object' || node === null) return [prefix];
  return Object.entries(node).flatMap(([key, value]) =>
    flattenKeys(value, prefix ? `${prefix}.${key}` : key),
  );
}

describe('translation dictionaries', () => {
  const esKeys = flattenKeys(es).sort();
  const enKeys = flattenKeys(en).sort();

  it('define the same keys in every language', () => {
    expect(enKeys).toEqual(esKeys);
  });

  it('have no empty translations', () => {
    for (const dictionary of [es, en]) {
      const values = JSON.stringify(dictionary).match(/:\s*""/g);
      expect(values).toBeNull();
    }
  });
});
