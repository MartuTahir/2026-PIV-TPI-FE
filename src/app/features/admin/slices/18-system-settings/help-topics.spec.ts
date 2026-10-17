import { describe, expect, it } from 'vitest';

import en from '../../../../../assets/i18n/en.json';
import es from '../../../../../assets/i18n/es.json';
import { SYSTEM_SETTINGS_HELP_SOURCES } from './help-sources';
import { SYSTEM_SETTINGS_HELP_TOPICS } from './help-topics';

/** Reads a dot-separated key out of a nested dictionary; `undefined` when it is not there. */
function lookup(dictionary: unknown, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        typeof node === 'object' && node !== null
          ? (node as Record<string, unknown>)[part]
          : undefined,
      dictionary,
    );
}

/** The text of a key, or an empty string when it is missing or not a text. */
function textOf(dictionary: unknown, key: string): string {
  const value = lookup(dictionary, key);
  return typeof value === 'string' ? value.trim() : '';
}

describe('SYSTEM_SETTINGS_HELP_TOPICS', () => {
  const topics = Object.values(SYSTEM_SETTINGS_HELP_TOPICS);

  it('has a help for exactly the concepts the person approved', () => {
    expect(Object.keys(SYSTEM_SETTINGS_HELP_TOPICS).sort()).toEqual([
      'formats',
      'overview',
      'region',
      'reportPeriod',
    ]);
  });

  for (const topic of topics) {
    it(`has the title and each step of "${topic.id}" written in Spanish and in English`, () => {
      const keys = [topic.titleKey, ...topic.stepKeys];
      expect(keys.filter(key => textOf(es, key) === '')).toEqual([]);
      expect(keys.filter(key => textOf(en, key) === '')).toEqual([]);
    });

    it(`keeps "${topic.id}" brief (one to three steps) and backs it with a source`, () => {
      expect(topic.stepKeys.length).toBeGreaterThanOrEqual(1);
      expect(topic.stepKeys.length).toBeLessThanOrEqual(3);
      const sources =
        SYSTEM_SETTINGS_HELP_SOURCES[topic.id as keyof typeof SYSTEM_SETTINGS_HELP_SOURCES];
      expect(sources.length).toBeGreaterThanOrEqual(1);
    });
  }

  it('has sources for the topics that exist and for no other', () => {
    expect(Object.keys(SYSTEM_SETTINGS_HELP_SOURCES).sort()).toEqual(
      Object.keys(SYSTEM_SETTINGS_HELP_TOPICS).sort(),
    );
  });

  it('does not repeat the id or the keys of another topic', () => {
    const keys = topics.flatMap(topic => [topic.titleKey, ...topic.stepKeys]);
    expect(new Set(topics.map(topic => topic.id)).size).toBe(topics.length);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
