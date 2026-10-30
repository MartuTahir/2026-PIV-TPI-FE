import { Observable, forkJoin, map, of, switchMap } from 'rxjs';

/** A server page of rows, as Users answers its platform directories. */
export interface ItemsPage<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

/** Pages read for one directory: a guard so a wrong page count never floods the API. */
const MAX_PAGES = 50;

/**
 * Reads every page of a server-paginated directory and answers them as one page, so a screen can
 * search, filter and sort the whole set. Rows are identified by `id`: the backend pages by offset,
 * so a row created between two reads can show up twice, and the repeat is dropped.
 */
export function readAllItems<T extends { readonly id: string }>(
  fetchPage: (page: number) => Observable<ItemsPage<T>>,
): Observable<ItemsPage<T>> {
  return fetchPage(0).pipe(
    switchMap(first => {
      const pages = Math.min(first.totalPages, MAX_PAGES);
      if (pages <= 1) return of(first);
      const rest = Array.from({ length: pages - 1 }, (_, index) => fetchPage(index + 1));
      return forkJoin(rest).pipe(
        map(others => {
          const seen = new Set<string>();
          const items = [first, ...others]
            .flatMap(page => page.items)
            .filter(item => !seen.has(item.id) && !!seen.add(item.id));
          return { ...first, items, size: items.length, totalPages: 1 };
        }),
      );
    }),
  );
}
