import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { AiQuizError, aiQuizErrorView, uniqueByVersion } from './ai-quiz.rules';
import { TheoryItem } from './theory-bank.models';

const item = (itemVersionId: number): TheoryItem =>
  ({ itemId: itemVersionId, itemVersionId, statement: 'x' }) as TheoryItem;

describe('AI quiz rules', () => {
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
