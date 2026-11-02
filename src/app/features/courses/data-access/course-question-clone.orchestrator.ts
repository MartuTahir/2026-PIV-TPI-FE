import { Observable, concatMap, from, map, reduce, switchMap } from 'rxjs';

import type {
  TheoryItem,
  TheoryItemRequest,
  TheoryItemSummary,
} from '../../challenges/theoretical-challenges/data-access/theory-bank.models';

/** Only the bank operations needed to copy selected questions into a new cohort. */
export interface CourseQuestionClonePort {
  getItem(itemId: number): Observable<TheoryItem>;
  createItem(request: TheoryItemRequest, cohortId: string): Observable<TheoryItem>;
}

/** Creates independent copies of selected source-bank questions in their original order. */
export function cloneSelectedCourseQuestions(
  bank: CourseQuestionClonePort,
  sourceQuestions: readonly TheoryItemSummary[],
  selectedIds: ReadonlySet<number>,
  destinationCohortId: string,
): Observable<number> {
  return from(sourceQuestions.filter(question => selectedIds.has(question.itemId))).pipe(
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
          ),
        ),
      ),
    ),
    map(() => 1),
    reduce((count, copied) => count + copied, 0),
  );
}
