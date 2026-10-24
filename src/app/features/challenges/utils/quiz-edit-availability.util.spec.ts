import { describe, expect, it } from 'vitest';

import { offersQuizEdit, quizEditAvailability } from './quiz-edit-availability.util';

describe('quizEditAvailability', () => {
  it('lets a draft without attempts be edited', () => {
    expect(quizEditAvailability({ status: 'DRAFT' }, true)).toBe('available');
  });

  it('closes a draft whose quiz already has an attempt', () => {
    expect(quizEditAvailability({ status: 'DRAFT' }, false)).toBe('attempts');
  });

  it('keeps a draft in checking while the attempts are still being asked', () => {
    expect(quizEditAvailability({ status: 'DRAFT' }, undefined)).toBe('checking');
  });

  it('closes a published challenge whatever the attempts say', () => {
    expect(quizEditAvailability({ status: 'PUBLISHED' }, true)).toBe('published');
    expect(quizEditAvailability({ status: 'PUBLISHED' }, false)).toBe('published');
    expect(quizEditAvailability({ status: 'PUBLISHED' }, undefined)).toBe('published');
  });

  it('closes an archived challenge whatever the attempts say', () => {
    expect(quizEditAvailability({ status: 'ARCHIVED' }, true)).toBe('archived');
    expect(quizEditAvailability({ status: 'ARCHIVED' }, undefined)).toBe('archived');
  });
});

describe('offersQuizEdit', () => {
  it('offers the action only for theoretical challenges the viewer manages', () => {
    expect(offersQuizEdit({ type: 'THEORETICAL' }, true)).toBe(true);
    expect(offersQuizEdit({ type: 'THEORETICAL' }, false)).toBe(false);
  });

  it('never offers it for a practical challenge, which has no quiz', () => {
    expect(offersQuizEdit({ type: 'PRACTICAL' }, true)).toBe(false);
  });
});
