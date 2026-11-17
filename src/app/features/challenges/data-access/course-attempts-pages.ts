import { HttpContext } from '@angular/common/http';

import { EMPTY, Observable, expand, map, reduce } from 'rxjs';

import { HttpGenericService } from '../../../core/http';

/** Page size of Motor's course attempt lists; the server caps it at 2000. */
export const COURSE_ATTEMPTS_PAGE_SIZE = 500;

/** Header with the total of a Motor course attempt list. */
const TOTAL_COUNT_HEADER = 'X-Total-Count';

/**
 * Reads every page of a Motor course attempt list (`/courses/{id}/attempts` and
 * `/courses/{id}/challenges/{id}/attempts`). The body is a bare array and the total comes in
 * `X-Total-Count`; a body-only read would silently stop at the first page.
 *
 * @param http the HTTP client
 * @param endpoint the list endpoint
 * @param params extra query params, e.g. `status`
 * @param context request context, e.g. a quiet one
 * @returns every item, in server order
 */
export function fetchAllCourseAttempts<T>(
  http: HttpGenericService,
  endpoint: string,
  params: Record<string, string> = {},
  context?: HttpContext,
): Observable<T[]> {
  const page = (index: number): Observable<{ index: number; items: T[]; total: number }> =>
    http
      .getResponse<T[]>(endpoint, {
        params: { ...params, page: index, size: COURSE_ATTEMPTS_PAGE_SIZE },
        context,
      })
      .pipe(
        map(response => {
          const items = response.body ?? [];
          const header = Number(response.headers.get(TOTAL_COUNT_HEADER));
          // Without a usable total the first page is all there is to trust.
          const total = Number.isInteger(header) && header >= 0 ? header : items.length;
          return { index, items, total };
        }),
      );
  return page(0).pipe(
    expand(current => {
      const read = (current.index + 1) * COURSE_ATTEMPTS_PAGE_SIZE;
      // An empty page ends the walk even if the total says otherwise, so it never loops.
      return current.items.length > 0 && read < current.total ? page(current.index + 1) : EMPTY;
    }, 1),
    reduce((all, current) => all.concat(current.items), [] as T[]),
  );
}
