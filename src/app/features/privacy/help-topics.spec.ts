import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import pt from '../../../assets/i18n/pt.json';

import { PRIVACY_HELP_SOURCES } from './help-sources';
import { PRIVACY_HELP_TOPICS } from './help-topics';

function textOf(dictionary: unknown, key: string): string {
  const value = key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        typeof node === 'object' && node !== null
          ? (node as Record<string, unknown>)[part]
          : undefined,
      dictionary,
    );
  return typeof value === 'string' ? value.trim() : '';
}

describe('PRIVACY_HELP_TOPICS', () => {
  for (const topic of Object.values(PRIVACY_HELP_TOPICS)) {
    it('has "' + topic.id + '" in the three languages, brief and with a source', () => {
      const keys = [topic.titleKey, ...topic.stepKeys];
      for (const dictionary of [es, en, pt]) {
        expect(keys.filter(key => textOf(dictionary, key) === '')).toEqual([]);
      }
      expect(topic.stepKeys.length).toBeLessThanOrEqual(3);
      const sources = PRIVACY_HELP_SOURCES as Record<string, readonly string[]>;
      expect(sources[topic.id].length).toBeGreaterThan(0);
    });
  }
});
