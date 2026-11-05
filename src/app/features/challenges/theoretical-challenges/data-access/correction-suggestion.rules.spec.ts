import { describe, expect, it } from 'vitest';

import {
  canAcceptSuggestion,
  isSuspectAnswer,
  suggestionView,
} from './correction-suggestion.rules';
import { formatInScale } from './grade-scale';
import { CorrectionSuggestion } from './manual-correction.models';

const suggestion = (overrides: Partial<CorrectionSuggestion> = {}): CorrectionSuggestion => ({
  status: 'SUGGESTED',
  correct: true,
  suggestedPoints: 25,
  reviewReason: 'RUBRIC_MET',
  source: 'LLM_SERVICE',
  suspectAnswer: false,
  coverage: null,
  matchedTerms: null,
  missingTerms: null,
  needsReview: true,
  correctionPath: 'AI',
  aiOutcome: 'APPLIED',
  score: 1,
  justification: 'Explica la diferencia entre pila y cola.',
  ...overrides,
});

const byTerms = (overrides: Partial<CorrectionSuggestion> = {}): CorrectionSuggestion =>
  suggestion({
    reviewReason: 'PARTIAL_COVERAGE',
    correctionPath: 'NO_AI',
    aiOutcome: 'NOT_APPLIED',
    score: null,
    justification: null,
    coverage: 0.5,
    matchedTerms: ['pila'],
    missingTerms: ['cola'],
    ...overrides,
  });

describe('correction suggestion rules (HU123)', () => {
  describe('suggestionView', () => {
    it('says there is no suggestion for an answer queued before HU91', () => {
      expect(suggestionView(null, 100)).toEqual({ kind: 'none' });
      expect(suggestionView(undefined, 100)).toEqual({ kind: 'none' });
    });

    it('says the suggestion is on its way while Tema 07 has not answered', () => {
      expect(suggestionView(suggestion({ status: 'REQUESTED' }), 100)).toEqual({
        kind: 'requested',
      });
    });

    it('says the AI could not help when Tema 07 failed or could not grade it', () => {
      expect(suggestionView(suggestion({ status: 'UNAVAILABLE' }), 100)).toEqual({
        kind: 'unavailable',
      });
    });

    describe('when the AI failed (ai_outcome UNAVAILABLE)', () => {
      const aiFailed = (overrides: Partial<CorrectionSuggestion> = {}): CorrectionSuggestion =>
        byTerms({ aiOutcome: 'UNAVAILABLE', correctionPath: 'AI', ...overrides });

      it('falls back to the suggestion by key terms, flagged as a fallback, when it has a verdict', () => {
        expect(suggestionView(aiFailed({ correct: false, suggestedPoints: 10 }), 100)).toEqual({
          kind: 'terms',
          correct: false,
          points: formatInScale(10, 100),
          matchedTerms: ['pila'],
          missingTerms: ['cola'],
          aiFailed: true,
        });
      });

      it('says the AI could not help when the key terms found no support', () => {
        expect(suggestionView(aiFailed({ reviewReason: 'NO_SUPPORT' }), 100)).toEqual({
          kind: 'unavailable',
        });
      });

      it('says the AI could not help when the reason is unknown or undecided', () => {
        expect(suggestionView(aiFailed({ reviewReason: 'SOMETHING_NEW' }), 100)).toEqual({
          kind: 'unavailable',
        });
        expect(suggestionView(aiFailed({ reviewReason: 'REVIEW' }), 100)).toEqual({
          kind: 'unavailable',
        });
      });

      it('says the AI could not help without a verdict or without points', () => {
        expect(suggestionView(aiFailed({ correct: null }), 100)).toEqual({ kind: 'unavailable' });
        expect(suggestionView(aiFailed({ suggestedPoints: null }), 100)).toEqual({
          kind: 'unavailable',
        });
      });

      it('does not let the professor accept the fallback with one click', () => {
        expect(canAcceptSuggestion(suggestionView(aiFailed(), 100))).toBe(false);
      });
    });

    it('says there is no material when the question is not from the generator or has no support', () => {
      expect(suggestionView(suggestion({ status: 'NO_ORIGIN' }), 100)).toEqual({
        kind: 'noMaterial',
      });
      expect(suggestionView(byTerms({ reviewReason: 'NO_SUPPORT' }), 100)).toEqual({
        kind: 'noMaterial',
      });
    });

    it('shows the rubric verdict, the points on the scale and the justification when the AI graded it', () => {
      expect(suggestionView(suggestion(), 10)).toEqual({
        kind: 'rubric',
        met: true,
        points: '2,50',
        justification: 'Explica la diferencia entre pila y cola.',
        criteria: [],
      });
    });

    describe('breakdown by criterion (D24 T-R3)', () => {
      const breakdown = [
        { key: 'concepto', name: 'Concepto', weight: 60, score: 1, justification: 'Lo define.' },
        { key: 'ejemplo', name: 'Ejemplo', weight: 40, score: 0, justification: 'No da uno.' },
      ];

      it('passes each criterion of an APPLIED suggestion, in order, with its numbers on 100', () => {
        const view = suggestionView(
          suggestion({ suggestedPoints: 60, criteriaScores: breakdown }),
          100,
        );

        expect(view).toMatchObject({
          kind: 'rubric',
          points: '60,00',
          criteria: [
            {
              key: 'concepto',
              name: 'Concepto',
              weight: '60',
              score: '100',
              justification: 'Lo define.',
            },
            {
              key: 'ejemplo',
              name: 'Ejemplo',
              weight: '40',
              score: '0',
              justification: 'No da uno.',
            },
          ],
        });
      });

      it('does not recalculate the grade: the points are the weighted total the service sent', () => {
        const view = suggestionView(
          suggestion({ suggestedPoints: 36, criteriaScores: breakdown }),
          100,
        );

        expect(view).toMatchObject({ kind: 'rubric', points: '36,00' });
      });

      it('writes decimal weights and partial scores with the decimal separator of the language', () => {
        const view = suggestionView(
          suggestion({
            criteriaScores: [
              { key: 'a', name: 'A', weight: 33.3, score: 0.755, justification: 'Casi.' },
            ],
          }),
          100,
          'es-AR',
        );

        expect(view).toMatchObject({ criteria: [{ weight: '33,3', score: '75,5' }] });
      });

      it('shows no breakdown for a rubric of one text, null or absent', () => {
        expect(suggestionView(suggestion({ criteriaScores: null }), 100)).toMatchObject({
          criteria: [],
        });
        expect(suggestionView(suggestion(), 100)).toMatchObject({ criteria: [] });
      });

      it('never shows a residual breakdown next to a suggestion by terms', () => {
        const view = suggestionView(byTerms({ criteriaScores: breakdown }), 100);

        expect(view.kind).toBe('terms');
        expect(view).not.toHaveProperty('criteria');
      });
    });

    it('keeps the partial credit of a rubric not met, as the service suggests it', () => {
      const view = suggestionView(
        suggestion({
          correct: false,
          reviewReason: 'RUBRIC_NOT_MET',
          score: 0.4,
          suggestedPoints: 10,
        }),
        100,
      );

      expect(view).toEqual({
        kind: 'rubric',
        met: false,
        points: '10,00',
        justification: 'Explica la diferencia entre pila y cola.',
        criteria: [],
      });
    });

    it('shows the found and the missing terms when the suggestion comes from the coverage', () => {
      expect(suggestionView(byTerms({ correct: false, suggestedPoints: 0 }), 100)).toEqual({
        kind: 'terms',
        correct: false,
        points: '0,00',
        matchedTerms: ['pila'],
        missingTerms: ['cola'],
        aiFailed: false,
      });
    });

    it('reads a suggestion without ai_outcome, saved before D19, as one by terms', () => {
      const view = suggestionView(
        byTerms({ aiOutcome: null, matchedTerms: null, missingTerms: null }),
        100,
      );

      expect(view).toEqual({
        kind: 'terms',
        correct: true,
        points: '25,00',
        matchedTerms: [],
        missingTerms: [],
        aiFailed: false,
      });
    });

    it('asks to review when the AI could not decide', () => {
      expect(
        suggestionView(byTerms({ reviewReason: 'SEMANTIC_UNCERTAIN', correct: null }), 100),
      ).toEqual({
        kind: 'review',
      });
      expect(suggestionView(suggestion({ reviewReason: 'REVIEW' }), 100)).toEqual({
        kind: 'review',
      });
    });

    it('asks to review a suggestion without a verdict or without points', () => {
      expect(suggestionView(suggestion({ correct: null }), 100)).toEqual({ kind: 'review' });
      expect(suggestionView(suggestion({ suggestedPoints: null }), 100)).toEqual({
        kind: 'review',
      });
    });

    it('never reads an unknown value as correct: it asks to review', () => {
      expect(suggestionView(suggestion({ status: 'SOMETHING_NEW' }), 100)).toEqual({
        kind: 'review',
      });
      expect(suggestionView(suggestion({ aiOutcome: 'PARTIALLY_APPLIED' }), 100)).toEqual({
        kind: 'review',
      });
      expect(suggestionView(suggestion({ reviewReason: 'BRAND_NEW_REASON' }), 100)).toEqual({
        kind: 'review',
      });
    });
  });

  describe('canAcceptSuggestion', () => {
    it('lets the professor accept only a suggestion the AI made with the rubric', () => {
      expect(canAcceptSuggestion(suggestionView(suggestion(), 100))).toBe(true);
    });

    it('does not offer to accept a suggestion by key terms: it did not go through the AI', () => {
      expect(canAcceptSuggestion(suggestionView(byTerms(), 100))).toBe(false);
    });

    it('does not offer to accept when there is nothing to accept or it has to be reviewed', () => {
      for (const view of [
        suggestionView(null, 100),
        suggestionView(suggestion({ status: 'REQUESTED' }), 100),
        suggestionView(suggestion({ status: 'UNAVAILABLE' }), 100),
        suggestionView(suggestion({ status: 'NO_ORIGIN' }), 100),
        suggestionView(suggestion({ reviewReason: 'REVIEW' }), 100),
      ]) {
        expect(canAcceptSuggestion(view)).toBe(false);
      }
    });
  });

  describe('isSuspectAnswer', () => {
    it('flags an answer that seems to carry instructions for a model, whatever the suggestion says', () => {
      expect(isSuspectAnswer(suggestion({ suspectAnswer: true }))).toBe(true);
      expect(isSuspectAnswer(suggestion({ suspectAnswer: true, status: 'UNAVAILABLE' }))).toBe(
        true,
      );
    });

    it('does not flag an answer without the mark or without a suggestion', () => {
      expect(isSuspectAnswer(suggestion())).toBe(false);
      expect(isSuspectAnswer(suggestion({ suspectAnswer: null }))).toBe(false);
      expect(isSuspectAnswer(null)).toBe(false);
    });
  });
});
