import { FakeI18nPort } from '../../../../core/i18n/i18n-testing';

import { buildAttemptReview } from './attempt-review';
import { AttemptResult, StudentContent } from './student-attempt.models';

const view: StudentContent = {
  contentId: 'c-1',
  questions: [
    { itemVersionId: 1, statement: 'Q1', type: 'TRUE_FALSE', points: 50, payload: {} },
    { itemVersionId: 2, statement: 'Q2', type: 'OPEN_ANSWER', points: 50, payload: {} },
    { itemVersionId: 3, statement: 'Q3', type: 'OPEN_ANSWER', points: 50, payload: {} },
  ],
  draft: { savedAt: 'x', answers: [{ itemVersionId: 2, response: { answer: 'mi respuesta' } }] },
};

const result: AttemptResult = {
  attemptId: 'a-1',
  status: 'GRADED',
  submitted: true,
  correction: 'DEFERRED',
  grade: 50,
  submittedAt: null,
  items: [
    { itemVersionId: 1, pointsObtained: 50, pointsPossible: 50 },
    { itemVersionId: 2, pointsObtained: 40, pointsPossible: 50 },
    { itemVersionId: 3, pointsObtained: 10, pointsPossible: 50 },
  ],
  manuallyAdjusted: false,
};

describe('buildAttemptReview with the professor feedback (HU121)', () => {
  it('attaches the feedback and the AI help to the question they belong to', () => {
    const review = buildAttemptReview(view, result, new FakeI18nPort(), {
      questions: [
        { itemVersionId: 2, teacherFeedback: 'Faltó un ejemplo', aiAssisted: true },
        { itemVersionId: 3, teacherFeedback: null, aiAssisted: true },
      ],
    });

    expect(review.questions.map(q => q.teacherFeedback)).toEqual([null, 'Faltó un ejemplo', null]);
    expect(review.questions.map(q => q.aiAssisted)).toEqual([false, true, true]);
  });

  it('keeps a question corrected with AI help even when the professor wrote nothing', () => {
    const review = buildAttemptReview(view, result, new FakeI18nPort(), {
      questions: [{ itemVersionId: 3, aiAssisted: true }],
    });

    expect(review.questions[2].aiAssisted).toBe(true);
    expect(review.questions[2].teacherFeedback).toBeNull();
  });

  it('reads a blank feedback as no feedback', () => {
    const review = buildAttemptReview(view, result, new FakeI18nPort(), {
      questions: [{ itemVersionId: 2, teacherFeedback: '   ' }],
    });

    expect(review.questions[1].teacherFeedback).toBeNull();
  });

  it('builds the same review without feedback when the review could not be read', () => {
    const review = buildAttemptReview(view, result, new FakeI18nPort(), null);
    const withoutArgument = buildAttemptReview(view, result, new FakeI18nPort());

    expect(review.questions.every(q => q.teacherFeedback === null && !q.aiAssisted)).toBe(true);
    expect(withoutArgument).toEqual(review);
  });

  it('reads the grade set by hand from the result, the same way with or without feedback (10.6)', () => {
    const adjusted = buildAttemptReview(
      view,
      { ...result, manuallyAdjusted: true },
      new FakeI18nPort(),
      null,
    );
    const calculated = buildAttemptReview(view, result, new FakeI18nPort(), null);

    expect(adjusted.manuallyAdjusted).toBe(true);
    expect(calculated.manuallyAdjusted).toBe(false);
  });
});
