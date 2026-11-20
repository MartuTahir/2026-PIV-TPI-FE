import { computed, linkedSignal, signal, untracked, type Signal } from '@angular/core';
import { rxResource, toObservable } from '@angular/core/rxjs-interop';

import {
  EMPTY,
  catchError,
  concat,
  defer,
  expand,
  filter,
  map,
  of,
  startWith,
  switchMap,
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

/**
 * Streams the cursor history to the screens as each page arrives. A balance change queues only
 * a fresh first page, after the initial walk if it is still running. A scope change or retry
 * starts a new walk and cancels the old one.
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
      const seenCursors = new Set<string>();
      const readPage = (
        index: number,
        cursor?: string,
      ): Observable<{ page: HistoryPage<T>; index: number }> =>
        read(params, cursor).pipe(map(page => ({ page, index })));
      const fullHistory = defer(() => readPage(1)).pipe(
        expand(({ page, index }) => {
          const cursor = page.nextCursor;
          if (cursor === null || index >= CREDIT_HISTORY_MAX_PAGES) return EMPTY;
          if (seenCursors.has(cursor)) throw new Error('Repeated credit history cursor');
          seenCursors.add(cursor);
          return readPage(index + 1, cursor);
        }),
        map(({ page, index }) => {
          const items = mergeMovements(state.window?.items ?? [], page.items);
          const more = page.nextCursor !== null;
          state = {
            loading: more && index < CREDIT_HISTORY_MAX_PAGES,
            window: {
              items: items.slice(0, CREDIT_HISTORY_MAX_ITEMS),
              capped:
                (more && index === CREDIT_HISTORY_MAX_PAGES) ||
                items.length > CREDIT_HISTORY_MAX_ITEMS,
            },
          };
          return state;
        }),
        catchError((fullError: unknown) => {
          state = { ...state, loading: false, fullError };
          return of(state);
        }),
      );
      const latestMovements = refreshes.pipe(
        filter(revision => revision > initialRevision),
        switchMap(() =>
          read(params).pipe(
            map(page => {
              const previous = state.window ?? untracked(window);
              const items = mergeMovements(page.items, previous?.items ?? []);
              state = {
                loading: false,
                fullError: state.fullError,
                window: {
                  items: items.slice(0, CREDIT_HISTORY_MAX_ITEMS),
                  capped: !!previous?.capped || items.length > CREDIT_HISTORY_MAX_ITEMS,
                },
              };
              return state;
            }),
            catchError((refreshError: unknown) => {
              state = { ...state, loading: false, refreshError };
              return of(state);
            }),
            startWith({ ...state, loading: true }),
          ),
        ),
      );
      return concat(fullHistory, latestMovements);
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
  return {
    window: window.asReadonly(),
    isLoading: computed(() => history.isLoading() || !!state()?.loading),
    error: computed(() => state()?.fullError ?? state()?.refreshError ?? history.error()),
    reload: (): void => {
      history.reload();
    },
    refreshLatest: () => refreshRevision.update(revision => revision + 1),
  };
}
