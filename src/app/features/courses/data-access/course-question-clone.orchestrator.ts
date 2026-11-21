import { Observable, concatMap, finalize, from, map, of, reduce, switchMap, tap } from 'rxjs';

import type {
  TheoryItem,
  TheoryItemRequest,
  TheoryItemSummary,
} from '../../challenges/theoretical-challenges/data-access/theory-bank.models';

/** Only the bank operations needed to copy selected questions into a new cohort. */
export interface CourseQuestionClonePort {
  getItem(itemId: number): Observable<TheoryItem>;
  createItem(
    request: TheoryItemRequest,
    cohortId: string,
    reloadAfterCreate?: boolean,
  ): Observable<TheoryItem>;
  reload?(): void;
}

/** Number of successfully copied questions and the total selected for this operation. */
export interface CourseQuestionCloneProgress {
  readonly completed: number;
  readonly total: number;
}

/** Creates independent copies of selected source-bank questions in their original order. */
export function cloneSelectedCourseQuestions(
  bank: CourseQuestionClonePort,
  sourceQuestions: readonly TheoryItemSummary[],
  selectedIds: ReadonlySet<number>,
  destinationCohortId: string,
  onProgress?: (progress: CourseQuestionCloneProgress) => void,
): Observable<number> {
  const selected = sourceQuestions.filter(question => selectedIds.has(question.itemId));
  if (selected.length === 0) return of(0);

  let completed = 0;
  onProgress?.({ completed, total: selected.length });
  return from(selected).pipe(
    concatMap(question =>
      bank.getItem(question.itemId).pipe(
        switchMap(item =>
          bank.createItem(
            {
              statement: item.statement,
              type: item.type,
              payload: item.payload,
              ...(item.criterion !== undefined ? { criterion: item.criterion } : {}),
              ...(item.aiCorrection !== undefined ? { aiCorrection: item.aiCorrection } : {}),
              ...(item.categories?.length
                ? { categoryIds: item.categories.map(category => category.id) }
                : {}),
            },
            destinationCohortId,
            false,
          ),
        ),
      ),
    ),
    tap(() => {
      completed += 1;
      onProgress?.({ completed, total: selected.length });
    }),
    map(() => 1),
    reduce((count, copied) => count + copied, 0),
    finalize(() => bank.reload?.()),
  );
}
