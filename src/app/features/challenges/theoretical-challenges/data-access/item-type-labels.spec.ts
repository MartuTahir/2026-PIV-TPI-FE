import { describe, expect, it } from 'vitest';

import { THEORY_ITEM_TYPES } from './theory-bank.models';
import { en, es } from '../../../../core/i18n/dictionaries.testing';

describe('myQuiz.types labels (H1)', () => {
  it.each([
    ['es', es],
    ['en', en],
  ])('has a translation for every question type in %s', (_lang, dictionary) => {
    const types = dictionary.myQuiz.types as Record<string, string>;
    for (const type of THEORY_ITEM_TYPES) {
      expect(types[type], type).toBeTruthy();
    }
  });
});
