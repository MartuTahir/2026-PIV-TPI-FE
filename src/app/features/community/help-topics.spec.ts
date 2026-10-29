import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import { COMMUNITY_HELP_SOURCES } from './help-sources';
import { COMMUNITY_HELP_TOPICS } from './help-topics';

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

describe('COMMUNITY_HELP_TOPICS', () => {
  const topics = Object.values(COMMUNITY_HELP_TOPICS);

  it('has a help for exactly the concepts that exist', () => {
    expect(Object.keys(COMMUNITY_HELP_TOPICS).sort()).toEqual([
      'answers',
      'audit',
      'community',
      'moderators',
      'reports',
      'yourAnswer',
    ]);
  });

  for (const topic of topics) {
    it(`has the title and each step of "${topic.id}" written in Spanish and in English`, () => {
      const keys = [topic.titleKey, ...topic.stepKeys];
      expect(keys.filter(key => textOf(es, key) === '')).toEqual([]);
      expect(keys.filter(key => textOf(en, key) === '')).toEqual([]);
    });

    it(`keeps "${topic.id}" brief (one to three steps)`, () => {
      expect(topic.stepKeys.length).toBeGreaterThanOrEqual(1);
      expect(topic.stepKeys.length).toBeLessThanOrEqual(3);
    });
  }

  it('backs the moderators help with a source', () => {
    expect(COMMUNITY_HELP_SOURCES.moderators.length).toBeGreaterThanOrEqual(1);
  });

  // The `community` topic predates the sources file and belongs to another team.
  it('has sources only for the topics added with evidence', () => {
    expect(Object.keys(COMMUNITY_HELP_SOURCES)).toEqual(['reports', 'audit', 'moderators']);
  });

  it('does not repeat the id or the keys of another topic', () => {
    const keys = topics.flatMap(topic => [topic.titleKey, ...topic.stepKeys]);
    expect(new Set(topics.map(topic => topic.id)).size).toBe(topics.length);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
