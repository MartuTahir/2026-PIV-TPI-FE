import { Observable, expand, last, map, of } from 'rxjs';

/** Largest `size` the users-service directory accepts (`GET /api/users`, 1..100). */
export const MAX_DIRECTORY_PAGE_SIZE = 100;

/** The slice of a page envelope needed to walk it; the case converter has made keys camelCase. */
export interface PageSlice<T> {
  readonly items: readonly T[];
  readonly totalPages: number;
}

/**
 * Reads a whole paged collection by requesting pages 0..totalPages-1 one after another.
 * Use it only where the screen really needs every row (client-side sort or filter); a screen
 * that can show one page should ask the server for that page instead.
 *
 * @param fetchPage requests one 0-based page
 * @returns every row, in page order
 */
export function fetchAllPages<T>(
  fetchPage: (page: number) => Observable<PageSlice<T>>,
): Observable<T[]> {
  return fetchPage(0).pipe(
    map(first => ({ page: 0, rows: [...first.items], totalPages: first.totalPages })),
    expand(state =>
      state.page + 1 >= state.totalPages
        ? of()
        : fetchPage(state.page + 1).pipe(
            map(next => ({
              page: state.page + 1,
              rows: [...state.rows, ...next.items],
              totalPages: next.totalPages,
            })),
          ),
    ),
    last(),
    map(state => state.rows),
  );
}
