import { describe, expect, it } from 'vitest';
import { en, es, pt } from '../../i18n/dictionaries.testing';

/** Prefixes the crop dialog is used with; its keys are built at runtime, so nothing else checks them. */
const PREFIXES = ['banner', 'photo'] as const;
const ADJUST_KEYS = [
  'title',
  'subtitle',
  'hint',
  'zoom',
  'zoomOut',
  'zoomIn',
  'zoomValue',
  'frameLabel',
  'cancel',
  'apply',
  'applying',
];
const ERROR_KEYS = ['invalid', 'exportFailed'];

function lookup(dictionary: unknown, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>(
      (node, key) => (node as Record<string, unknown> | undefined)?.[key],
      dictionary,
    );
}

describe('image crop dialog texts', () => {
  const dictionaries = { es, en, pt };

  for (const [language, dictionary] of Object.entries(dictionaries)) {
    for (const prefix of PREFIXES) {
      it(`has every ${prefix} text in ${language}`, () => {
        const keys = [
          ...ADJUST_KEYS.map(key => `profile.${prefix}.adjust.${key}`),
          ...ERROR_KEYS.map(key => `profile.${prefix}.errors.${key}`),
        ];

        const missing = keys.filter(key => {
          const value = lookup(dictionary, key);
          return typeof value !== 'string' || value.trim() === '';
        });

        expect(missing).toEqual([]);
      });
    }
  }
});
