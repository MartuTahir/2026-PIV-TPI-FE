import { computed, linkedSignal, signal, untracked, type Signal } from '@angular/core';
import { rxResource, toObservable } from '@angular/core/rxjs-interop';

import {
  EMPTY,
  catchError,
  concat,
  concatMap,
  defer,
  expand,
  filter,
  map,
  of,
  startWith,
  switchMap,
  tap,
  type Observable,
} from 'rxjs';

/** Movements per history read: the contract maximum. */
export const CREDIT_HISTORY_PAGE_LIMIT = 100;
export const CREDIT_HISTORY_MAX_PAGES = 20;
export const CREDIT_HISTORY_MAX_ITEMS = CREDIT_HISTORY_PAGE_LIMIT * CREDIT_HISTORY_MAX_PAGES;

export interface CreditHistoryRequest {
  readonly cohortId: string;
  readonly url: string;
  readonly params: Record<string, string>;
}

interface HistoryPage<T> {
  readonly items: readonly T[];
  readonly nextCursor: string | null;
}

interface HistoryWindow<T> {
  readonly items: readonly T[];
  readonly capped: boolean;
}

export interface CreditHistoryRead<T> {
  readonly window: Signal<HistoryWindow<T> | undefined>;
  readonly error: Signal<unknown>;
  readonly isLoading: Signal<boolean>;
  reload(): void;
  refreshLatest(): void;
}

interface HistoryState<T> {
  readonly window?: HistoryWindow<T>;
  readonly loading: boolean;
  readonly fullError?: unknown;
  readonly refreshError?: unknown;
}

function mergeMovements<T extends { id: string }>(first: readonly T[], rest: readonly T[]): T[] {
  const byId = new Map<string, T>();
  for (const movements of [first, rest]) {
    for (const movement of movements) {
      if (!byId.has(movement.id)) byId.set(movement.id, movement);
    }
  }
  return [...byId.values()];
}

function walkHistory<T extends { id: string }>(
  firstPage: Observable<HistoryPage<T>>,
  readPage: (cursor: string) => Observable<HistoryPage<T>>,
  retained: HistoryWindow<T> | undefined,
): Observable<HistoryState<T>> {
  const seenCursors = new Set<string>();
  let items: readonly T[] = [];
  let window = retained;
  return firstPage.pipe(
    map(page => ({ page, index: 1 })),
    expand(({ page, index }) => {
      const cursor = page.nextCursor;
      if (cursor === null || index >= CREDIT_HISTORY_MAX_PAGES) return EMPTY;
      if (seenCursors.has(cursor)) throw new Error('Repeated credit history cursor');
      seenCursors.add(cursor);
      return readPage(cursor).pipe(map(next => ({ page: next, index: index + 1 })));
    }),
    map(({ page, index }) => {
      items = mergeMovements(items, page.items);
      const more = page.nextCursor !== null;
      const loading = more && index < CREDIT_HISTORY_MAX_PAGES;
      // While retrying, keep the visible page reachable until the new window catches up.
      if (!loading || items.length >= (retained?.items.length ?? 0)) {
        window = {
          items: items.slice(0, CREDIT_HISTORY_MAX_ITEMS),
          capped:
            (more && index === CREDIT_HISTORY_MAX_PAGES) || items.length > CREDIT_HISTORY_MAX_ITEMS,
        };
      }
      return { loading, window };
    }),
    catchError((fullError: unknown) => of({ loading: false, window, fullError })),
  );
}

/**
 * Streams the cursor history as each page arrives. A balance change reads the first page and
 * walks its cursors only if that page cannot be joined to the previous window. A scope change
 * or retry starts a new walk from the beginning.
 */
export function createCreditHistory<T extends { id: string }>(
  request: () => CreditHistoryRequest | undefined,
  read: (request: CreditHistoryRequest, cursor?: string) => Observable<HistoryPage<T>>,
): CreditHistoryRead<T> {
  const scope = computed(() => request() ?? null, {
    equal: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });
  const refreshRevision = signal(0);
  const refreshes = toObservable(refreshRevision);
  const history = rxResource({
    params: scope,
    stream: ({ params }): Observable<HistoryState<T>> => {
      let state: HistoryState<T> = { loading: false };
      if (!params) return of(state);
      const initialRevision = untracked(refreshRevision);
      const readPage = (cursor?: string): Observable<HistoryPage<T>> => read(params, cursor);
      const fullHistory = walkHistory(defer(readPage), readPage, untracked(window));
      const latestMovements = refreshes.pipe(
        filter(revision => revision > initialRevision),
        concatMap(revision => {
          // Finish the current walk and skip queued refreshes superseded by a newer balance.
          if (revision !== untracked(refreshRevision)) return EMPTY;
          const previous = state.window;
          const previousIds = new Set(previous?.items.map(item => item.id));
          return readPage().pipe(
            switchMap(page => {
              // A cursor and no overlap mean a merge could skip the movements between windows.
              if (page.nextCursor !== null && !page.items.some(item => previousIds.has(item.id)))
                return walkHistory(of(page), readPage, previous);

              const items = mergeMovements(page.items, previous?.items ?? []);
              return of({
                loading: false,
                fullError: state.fullError,
                window: {
                  items: items.slice(0, CREDIT_HISTORY_MAX_ITEMS),
                  capped: !!previous?.capped || items.length > CREDIT_HISTORY_MAX_ITEMS,
                },
              });
            }),
            catchError((refreshError: unknown) => of({ ...state, loading: false, refreshError })),
            startWith({ ...state, loading: true }),
          );
        }),
      );
      return concat(fullHistory, latestMovements).pipe(
        tap(value => {
          state = value;
        }),
      );
    },
  });
  const state = computed<HistoryState<T> | undefined>(() =>
    history.hasValue() ? history.value() : undefined,
  );
  const window = linkedSignal<
    { scope: CreditHistoryRequest | null; window: HistoryWindow<T> | undefined },
    HistoryWindow<T> | undefined
  >({
    source: () => ({ scope: scope(), window: state()?.window }),
    computation: (current, previous) =>
      current.window ?? (previous?.source.scope === current.scope ? previous.value : undefined),
  });
  const isLoading = computed(() => history.isLoading() || !!state()?.loading);
  return {
    window: window.asReadonly(),
    isLoading,
    error: computed(() =>
      isLoading() ? undefined : (state()?.fullError ?? state()?.refreshError ?? history.error()),
    ),
    reload: (): void => {
      if (!isLoading()) history.reload();
    },
    refreshLatest: () => refreshRevision.update(revision => revision + 1),
  };
}
