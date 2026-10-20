import { describe, expect, it } from 'vitest';

import en from '../../../../../assets/i18n/en.json';
import es from '../../../../../assets/i18n/es.json';
import { AI_CONSUMPTION_HELP_SOURCES } from './help-sources';
import { AI_CONSUMPTION_HELP_TOPICS } from './help-topics';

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

function textOf(dictionary: unknown, key: string): string {
  const value = lookup(dictionary, key);
  return typeof value === 'string' ? value.trim() : '';
}

describe('AI_CONSUMPTION_HELP_TOPICS', () => {
  const topics = Object.values(AI_CONSUMPTION_HELP_TOPICS);

  it('has a help for exactly the concepts approved', () => {
    const topicKeys = Object.keys(AI_CONSUMPTION_HELP_TOPICS).sort();
    expect(topicKeys).toEqual(['estimated']);
  });

  for (const topic of topics) {
    it(`has the title and each step of "${topic.id}" written in Spanish and in English`, () => {
      const keys = [topic.titleKey, ...topic.stepKeys];
      const missingSpanish = keys.filter(key => textOf(es, key) === '');
      const missingEnglish = keys.filter(key => textOf(en, key) === '');

      expect(missingSpanish).toEqual([]);
      expect(missingEnglish).toEqual([]);
    });

    it(`keeps "${topic.id}" brief (one to three steps) and backs it with a source`, () => {
      const sources =
        AI_CONSUMPTION_HELP_SOURCES[topic.id as keyof typeof AI_CONSUMPTION_HELP_SOURCES];

      expect(topic.stepKeys.length).toBeGreaterThanOrEqual(1);
      expect(topic.stepKeys.length).toBeLessThanOrEqual(3);
      expect(sources).toBeDefined();
      expect(sources?.length).toBeGreaterThanOrEqual(1);
    });
  }

  it('has sources for the topics that exist and for no other', () => {
    const sourceKeys = Object.keys(AI_CONSUMPTION_HELP_SOURCES).sort();
    const topicKeys = Object.keys(AI_CONSUMPTION_HELP_TOPICS).sort();
    expect(sourceKeys).toEqual(topicKeys);
  });

  it('does not repeat the id or the keys of another topic', () => {
    const uniqueIds = new Set(topics.map(topic => topic.id));
    const allKeys = topics.flatMap(topic => [topic.titleKey, ...topic.stepKeys]);
    const uniqueKeys = new Set(allKeys);

    expect(uniqueIds.size).toBe(topics.length);
    expect(uniqueKeys.size).toBe(allKeys.length);
  });
});
