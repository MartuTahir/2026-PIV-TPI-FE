import { firstValueFrom, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import type {
  TheoryItem,
  TheoryItemSummary,
} from '../../challenges/theoretical-challenges/data-access/theory-bank.models';

import {
  cloneSelectedCourseQuestions,
  type CourseQuestionClonePort,
} from './course-question-clone.orchestrator';

const sourceQuestions: TheoryItemSummary[] = [1, 2, 3].map(itemId => ({
  itemId,
  itemVersionId: itemId + 10,
  versionNumber: 1,
  statement: `Question ${itemId}`,
  type: 'MULTIPLE_CHOICE',
  authorId: 'professor-1',
  totalVersions: 1,
  createdAt: '2026-11-01T00:00:00Z',
  usedInContents: 0,
}));

function detail(itemId: number): TheoryItem {
  return {
    ...sourceQuestions[itemId - 1],
    payload: { options: ['A', 'B'] },
    criterion: { correctIndex: 1 },
    categories: [{ id: 7, name: 'Basics' }],
    aiCorrection: false,
  };
}

describe('cloneSelectedCourseQuestions', () => {
  it('copies only selected questions, preserving their content and categories', async () => {
    const getItem = vi.fn((itemId: number) => of(detail(itemId)));
    const reload = vi.fn();
    const progress: { completed: number; total: number }[] = [];
    const createItem = vi.fn(
      (
        request: Parameters<CourseQuestionClonePort['createItem']>[0],
        _cohortId: string,
        _reloadAfterCreate?: boolean,
      ) => of({ ...detail(1), ...request }),
    );

    const copied = await firstValueFrom(
      cloneSelectedCourseQuestions(
        { getItem, createItem, reload },
        sourceQuestions,
        new Set([1, 3]),
        'destination',
        value => progress.push(value),
      ),
    );

    expect(copied).toBe(2);
    expect(getItem.mock.calls.map(([itemId]) => itemId)).toEqual([1, 3]);
    expect(createItem).toHaveBeenCalledTimes(2);
    expect(createItem.mock.calls[0]).toEqual([
      {
        statement: 'Question 1',
        type: 'MULTIPLE_CHOICE',
        payload: { options: ['A', 'B'] },
        criterion: { correctIndex: 1 },
        aiCorrection: false,
        categoryIds: [7],
      },
      'destination',
      false,
    ]);
    expect(progress).toEqual([
      { completed: 0, total: 2 },
      { completed: 1, total: 2 },
      { completed: 2, total: 2 },
    ]);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('makes no requests when every question is excluded', async () => {
    const getItem = vi.fn((itemId: number) => of(detail(itemId)));
    const createItem = vi.fn(
      (
        request: Parameters<CourseQuestionClonePort['createItem']>[0],
        _cohortId: string,
        _reloadAfterCreate?: boolean,
      ) => of({ ...detail(1), ...request }),
    );

    const copied = await firstValueFrom(
      cloneSelectedCourseQuestions(
        { getItem, createItem },
        sourceQuestions,
        new Set(),
        'destination',
      ),
    );

    expect(copied).toBe(0);
    expect(getItem).not.toHaveBeenCalled();
    expect(createItem).not.toHaveBeenCalled();
  });

  it('stops copying after a failed creation so the caller can report a partial clone', async () => {
    const getItem = vi.fn((itemId: number) => of(detail(itemId)));
    const createItem = vi.fn(() => throwError(() => new Error('Question creation failed')));

    try {
      await firstValueFrom(
        cloneSelectedCourseQuestions(
          { getItem, createItem },
          sourceQuestions,
          new Set([1, 2]),
          'destination',
        ),
      );
      throw new Error('Expected question creation to fail');
    } catch (error) {
      expect(error).toEqual(new Error('Question creation failed'));
    }
    expect(getItem).toHaveBeenCalledTimes(1);
  });

  it('omits absent optional fields and empty categories from the cloned request', async () => {
    const item = {
      ...sourceQuestions[0],
      payload: { answer: 'A' },
      criterion: undefined,
      categories: [],
    } as TheoryItem;
    const getItem = vi.fn(() => of(item));
    const createItem = vi.fn(
      (
        _request: Parameters<CourseQuestionClonePort['createItem']>[0],
        _cohortId: string,
        _reloadAfterCreate?: boolean,
      ) => of(item),
    );

    await firstValueFrom(
      cloneSelectedCourseQuestions({ getItem, createItem }, sourceQuestions, new Set([1]), 'copy'),
    );

    expect(createItem).toHaveBeenCalledWith(
      { statement: item.statement, type: item.type, payload: item.payload },
      'copy',
      false,
    );
  });

  it('stops before creating a copy when loading a source question fails', async () => {
    const getItem = vi.fn(() => throwError(() => new Error('Question unavailable')));
    const createItem = vi.fn();

    let failure: unknown;
    try {
      await firstValueFrom(
        cloneSelectedCourseQuestions(
          { getItem, createItem },
          sourceQuestions,
          new Set([1, 2]),
          'copy',
        ),
      );
    } catch (error) {
      failure = error;
    }

    expect(failure).toEqual(new Error('Question unavailable'));
    expect(getItem).toHaveBeenCalledTimes(1);
    expect(createItem).not.toHaveBeenCalled();
  });
});
