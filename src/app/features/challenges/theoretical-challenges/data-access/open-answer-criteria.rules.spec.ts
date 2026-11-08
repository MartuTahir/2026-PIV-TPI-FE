import { describe, expect, it } from 'vitest';

import {
  codePointLength,
  criteriaProblems,
  criteriaTextLength,
  criterionKey,
  criterionProblem,
  formatWeight,
  weightFitsHundredths,
  weightsAddUp,
} from './open-answer-criteria.rules';
import { OpenAnswerGradingCriterion } from './theory-bank.models';

const KEY_PATTERN = /^[\p{Ll}\p{Nd}_]{1,40}$/u;

const weighted = (...weights: number[]): OpenAnswerGradingCriterion[] =>
  weights.map((weight, i) => ({ key: `c${i}`, name: 'n', description: 'd', weight }));

describe('open answer criteria rules (D24)', () => {
  describe('formatWeight', () => {
    it('formats with the locale and at most two decimals', () => {
      expect(formatWeight(33.333, 'en-US')).toBe('33.33');
      expect(formatWeight(33.5, 'es-AR')).toBe('33,5');
      expect(formatWeight(100, 'en-US')).toBe('100');
    });
  });

  describe('criterionKey', () => {
    it('lowercases, drops accents and turns everything else into _', () => {
      expect(criterionKey('Aplicación del Patrón (MVC)', [])).toBe('aplicacion_del_patron_mvc');
    });

    it('adds _2, _3... when the key is taken', () => {
      expect(criterionKey('Claridad', ['claridad'])).toBe('claridad_2');
      expect(criterionKey('Claridad', ['claridad', 'claridad_2'])).toBe('claridad_3');
    });

    it('keeps at most 40 code points, suffix included', () => {
      const long = 'a'.repeat(60);

      expect(criterionKey(long, [])).toHaveLength(40);
      expect(criterionKey(long, ['a'.repeat(40)])).toBe(`${'a'.repeat(38)}_2`);
    });

    it('always matches the pattern of the back, even for a name with nothing usable', () => {
      for (const name of ['¿¡!?', '🙂🙂', 'Ñandú 2', '  ']) {
        expect(criterionKey(name, [])).toMatch(KEY_PATTERN);
      }
    });
  });

  describe('weightsAddUp', () => {
    it('adds in hundredths: 33.3 + 33.3 + 33.4 is 100', () => {
      expect(weightsAddUp(weighted(33.3, 33.3, 33.4))).toBe(true);
      // In this order plain floating point gives 99.99999999999999.
      expect(33.4 + 33.3 + 33.3).not.toBe(100);
      expect(weightsAddUp(weighted(33.4, 33.3, 33.3))).toBe(true);
    });

    it('rejects 99.99 and a weight that is not a number', () => {
      expect(weightsAddUp(weighted(50, 49.99))).toBe(false);
      expect(weightsAddUp(weighted(100, Number.NaN))).toBe(true);
      expect(weightsAddUp(weighted(Number.NaN))).toBe(false);
    });
  });

  describe('lengths in code points', () => {
    it('counts an emoji as 1', () => {
      expect('🙂'.length).toBe(2);
      expect(codePointLength('🙂')).toBe(1);
    });

    it('adds names, descriptions and the general instruction, trimmed', () => {
      const criteria = [{ key: 'a', name: ' 🙂 ', description: 'ab', weight: 100 }];

      expect(criteriaTextLength(criteria, ' xyz ')).toBe(6);
    });

    it('warns about a name of 101 code points but not of 100 emojis', () => {
      const base = { key: 'a', description: 'd', weight: 100 };

      expect(criterionProblem({ ...base, name: 'x'.repeat(101) }, 'name')).toBe(
        'criteria_name_too_long',
      );
      expect(criterionProblem({ ...base, name: '🙂'.repeat(100) }, 'name')).toBeNull();
    });

    it('leaves an empty name to the back, so a new row is not red', () => {
      expect(criterionProblem({ key: '', name: '', description: '', weight: 100 }, 'name')).toBe(
        null,
      );
    });
  });

  describe('weight scale (CI-69)', () => {
    it.each([50, 50.1, 12.5, 33.33, 0.01, 100])('takes %s, which fits in hundredths', weight => {
      expect(weightFitsHundredths(weight)).toBe(true);
    });

    it.each([33.333, 0.001, 50.005])('rejects %s, with more than 2 decimals', weight => {
      expect(weightFitsHundredths(weight)).toBe(false);
    });

    it('names the scale only for a weight that is otherwise in range', () => {
      const criterion = { key: 'a', name: 'n', description: 'd', weight: 33.333 };

      expect(criterionProblem(criterion, 'weight')).toBe('criteria_weight_scale');
      expect(criterionProblem({ ...criterion, weight: 100.001 }, 'weight')).toBe(
        'criteria_weight_invalid',
      );
    });
  });

  describe('criteriaProblems', () => {
    it('has none without criteria', () => {
      expect(criteriaProblems([], '')).toEqual([]);
    });

    it('has none for weights that add up to 100', () => {
      expect(criteriaProblems(weighted(33.3, 33.3, 33.4), '')).toEqual([]);
    });

    it('names a weight out of range and the sum that follows from it', () => {
      expect(criteriaProblems(weighted(100100), '')).toEqual([
        'criteria_weight_invalid',
        'criteria_weights_sum',
      ]);
    });

    it('names a sum that is not 100', () => {
      expect(criteriaProblems(weighted(50, 40), '')).toEqual(['criteria_weights_sum']);
    });

    it('names a text over the limit', () => {
      expect(criteriaProblems(weighted(100), 'x'.repeat(4001))).toEqual(['criteria_text_too_long']);
    });
  });
});
