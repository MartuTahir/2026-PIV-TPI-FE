import en from '../../../../assets/i18n/en.json';
import es from '../../../../assets/i18n/es.json';
import pt from '../../../../assets/i18n/pt.json';
import type { I18nPort } from '../../../core/i18n';

import {
  KNOWN_DATA_KEYS,
  dataKeyCategory,
  dataKeyName,
  dataKeySection,
  humanizeDataKey,
  isImmediate,
} from './data-keys';

function lookup(dictionary: unknown, key: string): string {
  const value = key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        typeof node === 'object' && node !== null
          ? (node as Record<string, unknown>)[part]
          : undefined,
      dictionary,
    );
  return typeof value === 'string' ? value : '';
}

/** Dictionary-backed stand-in: a missing key answers the key, as the real one does. */
function i18nOf(dictionary: unknown): I18nPort {
  return { t: (key: string) => lookup(dictionary, key) || key } as unknown as I18nPort;
}

describe('data keys', () => {
  it('names every datum users documents, in es, en and pt', () => {
    for (const dictionary of [es, en, pt]) {
      for (const key of KNOWN_DATA_KEYS) {
        expect(lookup(dictionary, `privacy.dataKeys.${key}`)).not.toBe('');
      }
    }
  });

  it('puts every datum in a section with a name', () => {
    for (const key of KNOWN_DATA_KEYS) {
      expect(lookup(es, `privacy.dataSections.${dataKeySection(key)}`)).not.toBe('');
    }
  });

  it('never shows a key without text raw: it falls back to a readable name', () => {
    expect(dataKeyName(i18nOf(es), 'users.some_new_thing')).toBe('Some new thing');
    expect(humanizeDataKey('billing.invoice_lines')).toBe('Invoice lines');
    expect(dataKeyName(i18nOf(es), 'users.activity')).toBe('Actividad en la plataforma');
  });

  it('knows category A even when the back end does not send it, and never edits it', () => {
    for (const key of [
      'credentials',
      'linked_accounts',
      'permissions',
      'preferences',
      'profile',
      'sessions',
    ]) {
      expect(isImmediate({ dataKey: `users.${key}` })).toBe(true);
    }
    expect(isImmediate({ dataKey: 'users.activity' })).toBe(false);
    expect(dataKeyCategory({ dataKey: 'users.identity' })).toBe('C');
    expect(dataKeyCategory({ dataKey: 'users.activity', category: 'D' })).toBe('D');
  });
});
