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

  describe('practical frontend authoring keys', () => {
    const requiredKeys = [
      'practicalFrontend.label',
      'practicalFrontend.options.none',
      'practicalFrontend.options.angular',
      'practicalFrontend.options.typescript',
      'practicalFrontend.options.javascript',
      'practicalFrontend.options.static',
      'practicalFrontend.rejected',
      'practicalFrontend.badge',
      'practicalFrontend.emptyFolder',
      'contentPage.missing.frontendFile',
    ];

    it('exist in both Spanish and English dictionaries', () => {
      for (const key of requiredKeys) {
        expect(esKeys).toContain(key);
        expect(enKeys).toContain(key);
      }
    });

    it('interpolates {{ path }} in contentPage.missing.frontendFile for both languages', () => {
      expect(es.contentPage.missing.frontendFile).toContain('{{ path }}');
      expect(en.contentPage.missing.frontendFile).toContain('{{ path }}');
    });

    it('interpolates {{ kind }} in practicalFrontend.badge and practicalFrontend.emptyFolder for both languages', () => {
      expect(es.practicalFrontend.badge).toContain('{{ kind }}');
      expect(en.practicalFrontend.badge).toContain('{{ kind }}');
      expect(es.practicalFrontend.emptyFolder).toContain('{{ kind }}');
      expect(en.practicalFrontend.emptyFolder).toContain('{{ kind }}');
    });
  });
});
