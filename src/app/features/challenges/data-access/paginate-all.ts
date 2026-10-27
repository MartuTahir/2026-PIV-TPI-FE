import { HttpContext } from '@angular/common/http';

import { EMPTY, Observable, expand, map, reduce } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SpringPage } from '../../../core/pagination';

type CoursePage<T> = Pick<SpringPage<T>, 'content' | 'page' | 'totalPages'>;

/**
 * Fetches every page of a Spring-style paginated Courses endpoint.
 * Requests pages sequentially (`page`, `size: 100`) and concatenates `content`.
 * Rejects when a page echoes a wrong index, reports a non-integer or negative
 * `totalPages`, returns a non-array `content`, or returns an empty page while
 * more pages remain (which would loop forever).
 * @param context optional request context for every page, e.g. `skipErrorToast()` when the caller
 *   shows the failure itself
 */
export function paginateAll<T>(
  http: HttpGenericService,
  endpoint: string,
  context?: HttpContext,
): Observable<T[]> {
  const page = (index: number): Observable<CoursePage<T>> =>
    http.get<CoursePage<T>>(endpoint, { params: { page: index, size: 100 }, context }).pipe(
      map(result => {
        if (
          result.page !== index ||
          !Number.isInteger(result.totalPages) ||
          result.totalPages < 0 ||
          !Array.isArray(result.content) ||
          (result.content.length === 0 && index + 1 < result.totalPages)
        ) {
          throw new Error('Invalid pagination response');
        }
        return result;
      }),
    );
  return page(0).pipe(
    expand(result => (result.page + 1 < result.totalPages ? page(result.page + 1) : EMPTY), 1),
    reduce((items, result) => items.concat(result.content), [] as T[]),
  );
}
