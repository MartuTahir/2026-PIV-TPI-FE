import { describe, expect, it } from 'vitest';

import { LLM_PROVIDERS_HELP_SOURCES } from './help-sources';
import { LLM_PROVIDERS_HELP_TOPICS } from './help-topics';
import { en, es } from '../../../../core/i18n/dictionaries.testing';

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

describe('LLM_PROVIDERS_HELP_TOPICS', () => {
  for (const [name, topic] of Object.entries(LLM_PROVIDERS_HELP_TOPICS)) {
    it(`has the title and each step of "${topic.id}" in es and en`, () => {
      for (const key of [
        topic.titleKey,
        ...topic.stepKeys,
        ...(topic.staffKey ? [topic.staffKey] : []),
      ]) {
        expect(textOf(es, key)).not.toBe('');
        expect(textOf(en, key)).not.toBe('');
      }
    });

    it(`has documented sources for "${topic.id}"`, () => {
      const sources = LLM_PROVIDERS_HELP_SOURCES[name as keyof typeof LLM_PROVIDERS_HELP_TOPICS];
      expect(sources.length).toBeGreaterThanOrEqual(1);
    });
  }
});
