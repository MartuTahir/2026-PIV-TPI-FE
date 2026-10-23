import { describe, expect, it } from 'vitest';

import en from '../../../../../assets/i18n/en.json';
import es from '../../../../../assets/i18n/es.json';
import { GOLDEN_SET_PROFILE_HELP_SOURCES } from './help-sources';
import { GOLDEN_SET_PROFILE_HELP_TOPICS } from './help-topics';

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

describe('GOLDEN_SET_PROFILE_HELP_TOPICS', () => {
  const topics = Object.values(GOLDEN_SET_PROFILE_HELP_TOPICS);

  it('has a help for exactly the concepts the person approved', () => {
    // GIVEN / WHEN
    const topicKeys = Object.keys(GOLDEN_SET_PROFILE_HELP_TOPICS).sort();

    // THEN
    expect(topicKeys).toEqual(['institutionalProfile']);
  });

  for (const topic of topics) {
    it(`has the title and each step of "${topic.id}" written in Spanish and in English`, () => {
      // GIVEN
      const keys = [topic.titleKey, ...topic.stepKeys];

      // WHEN
      const missingSpanish = keys.filter(key => textOf(es, key) === '');
      const missingEnglish = keys.filter(key => textOf(en, key) === '');

      // THEN
      expect(missingSpanish).toEqual([]);
      expect(missingEnglish).toEqual([]);
    });

    it(`keeps "${topic.id}" brief (one to three steps) and backs it with a source`, () => {
      // GIVEN
      const sources =
        GOLDEN_SET_PROFILE_HELP_SOURCES[topic.id as keyof typeof GOLDEN_SET_PROFILE_HELP_SOURCES];

      // WHEN / THEN
      expect(topic.stepKeys.length).toBeGreaterThanOrEqual(1);
      expect(topic.stepKeys.length).toBeLessThanOrEqual(3);
      expect(sources).toBeDefined();
      expect(sources?.length).toBeGreaterThanOrEqual(1);
    });
  }

  it('has sources for the topics that exist and for no other', () => {
    // GIVEN
    const sourceKeys = Object.keys(GOLDEN_SET_PROFILE_HELP_SOURCES).sort();
    const topicKeys = Object.keys(GOLDEN_SET_PROFILE_HELP_TOPICS).sort();

    // THEN
    expect(sourceKeys).toEqual(topicKeys);
  });

  it('does not repeat the id or the keys of another topic', () => {
    // GIVEN
    const uniqueIds = new Set(topics.map(topic => topic.id));
    const allKeys = topics.flatMap(topic => [topic.titleKey, ...topic.stepKeys]);
    const uniqueKeys = new Set(allKeys);

    // THEN
    expect(uniqueIds.size).toBe(topics.length);
    expect(uniqueKeys.size).toBe(allKeys.length);
  });

  it('reads the three approved steps in Spanish and in English', () => {
    // GIVEN
    const topic = GOLDEN_SET_PROFILE_HELP_TOPICS.institutionalProfile;

    // WHEN
    const spanish = topic.stepKeys.map(key => textOf(es, key));
    const english = topic.stepKeys.map(key => textOf(en, key));

    // THEN
    expect(spanish).toEqual([
      'Es el golden set y la rúbrica con los que se calibran los modelos de la plataforma antes de usarlos como evaluador.',
      'El golden set son casos con puntajes humanos de referencia; la rúbrica define qué se puntúa y cuánto pesa cada dimensión.',
      'Cada línea muestra la versión en uso y cuándo se configuró; una versión publicada no cambia, editarla crea otra.',
    ]);
    expect(english).toEqual([
      'It is the golden set and the rubric that the platform models are calibrated with before they are used as evaluator.',
      'The golden set is a collection of cases with human reference scores; the rubric defines what is scored and how much each dimension weighs.',
      'Each line shows the version in use and when it was configured; a published version does not change, editing it creates another.',
    ]);
  });
});
