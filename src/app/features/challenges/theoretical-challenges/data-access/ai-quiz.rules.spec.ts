import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import {
  AiQuizError,
  aiQuizErrorView,
  approvedAfter,
  planDraftReview,
  uniqueByVersion,
} from './ai-quiz.rules';
import { DraftQuestion, DraftView } from './question-generator.models';
import { TheoryItem } from './theory-bank.models';

const question = (
  position: number,
  overrides: Partial<DraftQuestion> & { suspect?: boolean } = {},
): DraftQuestion => {
  const { suspect, ...rest } = overrides;
  return {
    id: `q-${position}`,
    position,
    type: 'MULTIPLE_CHOICE',
    difficulty: 'MEDIUM',
    statement: `Pregunta número ${position}`,
    reviewStatus: 'PENDING',
    edited: false,
    regenerationsUsed: 0,
    regenerationsLeft: 3,
    generationFailed: false,
    failureReasons: [],
    ...(suspect
      ? {
          source: {
            documentId: 'd',
            documentName: 'doc',
            pageNumber: 1,
            text: 'fragmento',
            instructionSuspect: true,
          },
        }
      : {}),
    ...rest,
  };
};

const draft = (questions: DraftQuestion[]): DraftView => ({
  generationRequestId: 'req-1',
  version: 1,
  status: 'IN_REVIEW',
  counts: { pending: 0, approved: 0, discarded: 0 },
  questions,
});

const item = (itemVersionId: number): TheoryItem =>
  ({ itemId: itemVersionId, itemVersionId, statement: 'x' }) as TheoryItem;

describe('AI quiz rules', () => {
  describe('planDraftReview', () => {
    it('approves the pending questions the generator trusts', () => {
      const plan = planDraftReview(draft([question(1), question(2)]));
      expect(plan.approve.map(q => q.position)).toEqual([1, 2]);
      expect(plan.discard).toEqual([]);
    });

    it('discards what could not be generated and what the generator flagged as suspect', () => {
      const plan = planDraftReview(
        draft([
          question(1),
          question(2, { generationFailed: true }),
          question(3, { suspect: true }),
        ]),
      );
      expect(plan.approve.map(q => q.position)).toEqual([1]);
      expect(plan.discard.map(q => q.position)).toEqual([2, 3]);
    });

    it('leaves alone the questions that were already reviewed', () => {
      const plan = planDraftReview(
        draft([
          question(1, { reviewStatus: 'APPROVED' }),
          question(2, { reviewStatus: 'DISCARDED' }),
          question(3),
        ]),
      );
      expect(plan.approve.map(q => q.position)).toEqual([3]);
      expect(plan.discard).toEqual([]);
    });
  });

  describe('approvedAfter', () => {
    it('adds the ones already approved to the ones about to be', () => {
      const current = draft([question(1, { reviewStatus: 'APPROVED' }), question(2), question(3)]);
      expect(approvedAfter(current, planDraftReview(current))).toBe(3);
    });

    it('is zero when nothing can be approved', () => {
      const current = draft([question(1, { generationFailed: true })]);
      expect(approvedAfter(current, planDraftReview(current))).toBe(0);
    });
  });

  describe('uniqueByVersion', () => {
    it('keeps the first of each bank version, in order (a quiz does not take the same question twice)', () => {
      expect(
        uniqueByVersion([item(3), item(1), item(3), item(2), item(1)]).map(i => i.itemVersionId),
      ).toEqual([3, 1, 2]);
    });
  });

  describe('aiQuizErrorView', () => {
    it('explains a failed generation with the message of its failure code', () => {
      const view = aiQuizErrorView(new AiQuizError('generation', 'req-1', 'INSUFFICIENT_MATERIAL'));
      expect(view.message).toBe('theoretical.generator.failure.insufficient');
      expect(view.reviewRequestId).toBeUndefined();
    });

    it('sends the professor to the draft when nothing could be approved or imported', () => {
      expect(aiQuizErrorView(new AiQuizError('nothing', 'req-1'))).toMatchObject({
        message: 'theoretical.aiQuiz.errors.nothing',
        reviewRequestId: 'req-1',
      });
      expect(aiQuizErrorView(new AiQuizError('importAll', 'req-1'))).toMatchObject({
        message: 'theoretical.aiQuiz.errors.importAll',
        reviewRequestId: 'req-1',
      });
    });

    it('keeps the draft reachable when the review or the approval failed', () => {
      const failure = new HttpErrorResponse({ status: 503 });
      const view = aiQuizErrorView(new AiQuizError('approval', 'req-1', undefined, failure));
      expect(view.reviewRequestId).toBe('req-1');
      expect(view.message).not.toBe('');
    });

    it('describes a plain HTTP error that did not come from a step', () => {
      const view = aiQuizErrorView(new HttpErrorResponse({ status: 0 }));
      expect(view.message).not.toBe('');
      expect(view.reviewRequestId).toBeUndefined();
    });
  });
});
