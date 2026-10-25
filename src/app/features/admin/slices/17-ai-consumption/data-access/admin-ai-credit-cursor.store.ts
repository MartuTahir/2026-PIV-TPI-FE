import { HttpResourceRef } from '@angular/common/http';
import { Signal, computed, effect, inject, signal, untracked } from '@angular/core';

import { signalStore, withMethods, withProps } from '@ngrx/signals';

import { httpStatusOf } from '../../../../../core/interceptors/auth.interceptor';

import {
  AdminCreditCallsQuery,
  AdminCreditHistory,
  AdminCreditHistoryQuery,
  AdminCreditHistoryView,
  AdminCreditMovement,
  CreditPhysicalCall,
  CreditPhysicalCallPage,
} from './admin-ai-credit.models';
import { AdminAiCreditsService, WithCursor } from './admin-ai-credits.service';

const STATUS_UNAUTHENTICATED = 401;
const STATUS_FORBIDDEN = 403;
const STATUS_INVALID = 422;

/**
 * Whether a failure denies the access: the screen then hides every row it had.
 *
 * @param error failure of a read.
 * @returns true for a 401 or a 403.
 */
export function isCreditAccessDenied(error: unknown): boolean {
  const status = httpStatusOf(error);
  return status === STATUS_UNAUTHENTICATED || status === STATUS_FORBIDDEN;
}

/**
 * Field-by-field equality of two flat queries: it does not depend on key order, and a missing key
 * equals one set to `undefined`.
 *
 * @param a one query.
 * @param b the other.
 * @returns whether both ask for the same thing.
 */
export function sameCreditQuery<T extends object>(a: T | undefined, b: T | undefined): boolean {
  if (a === b) {
    return true;
  }
  if (!a || !b) {
    return false;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof T>;
  return [...keys].every(key => a[key] === b[key]);
}

/** What every paged credit read answers. */
interface CursorPage<T> {
  asOf: string;
  items: T[];
  nextCursor: string | null;
}

/**
 * Rows of one paged read, loaded page after page with the opaque cursor of the service.
 *
 * The cursor belongs to its query: a new query starts again from the first page, and a page that
 * does not belong to the query on display is never added. There is no total nor remote sort, so
 * the only way forward is `more()` while `nextCursor` is not null.
 */
export interface CreditCursorList<Q, T> {
  /** Rows loaded so far, in the order of the service; empty after a 401/403. */
  readonly items: Signal<T[]>;
  /** Cursor of the next page; null once the service says there are no more. */
  readonly nextCursor: Signal<string | null>;
  /** When the service read the last page; null until the first page of the query arrives. */
  readonly asOf: Signal<string | null>;
  /** Whether a page is being read. */
  readonly loading: Signal<boolean>;
  /** Failure of the last page read; undefined when there is none. */
  readonly error: Signal<unknown>;
  /** Whether the last failure denied the access. */
  readonly denied: Signal<boolean>;
  /** Whether the rows on display belong to this query. */
  isQuery(query: Q | undefined): boolean;
  /** Shows another query, from its first page; undefined holds the read. */
  setQuery(query: Q | undefined): void;
  /** Reads the next page, when there is one and no read is running or failed. */
  more(): void;
  /** Reads the query again from its first page, with a new walk of the cursors. */
  refresh(): void;
  /** Reads the failed page again; after a 422 (a stale cursor) it starts from the first page. */
  retry(): void;
}

/** How a list reads its pages and recognises its rows. */
interface CursorListOptions<Q, P, T> {
  /** Reactive read of one page. */
  load: (request: () => WithCursor<Q> | undefined) => HttpResourceRef<P | undefined>;
  /** Key of a row, so a page read again does not repeat it. */
  key: (item: T) => string;
  /** Whether a page answered belongs to the query on display. */
  accepts: (page: P, query: Q) => boolean;
}

/**
 * Builds a cursor list. Call it in an injection context: it creates a resource and an effect.
 *
 * @param options how the list reads its pages.
 * @returns the list.
 */
function createCreditCursorList<Q extends object, T, P extends CursorPage<T>>(
  options: CursorListOptions<Q, P, T>,
): CreditCursorList<Q, T> {
  const query = signal<Q | undefined>(undefined);
  const cursor = signal<string | undefined>(undefined);
  const loaded = signal<T[]>([]);
  const nextCursor = signal<string | null>(null);
  const asOf = signal<string | null>(null);

  const page = options.load(() => {
    const current = query();
    return current && { ...current, cursor: cursor() };
  });
  const denied = computed(() => isCreditAccessDenied(page.error()));

  const reset = (): void => {
    cursor.set(undefined);
    loaded.set([]);
    nextCursor.set(null);
    asOf.set(null);
  };

  effect(() => {
    if (page.status() !== 'resolved' || !page.hasValue()) {
      return;
    }
    const value = page.value();
    const current = query();
    if (!value || !current || !options.accepts(value, current)) {
      return;
    }
    untracked(() => {
      const rows = new Map(loaded().map(item => [options.key(item), item]));
      for (const item of value.items) {
        rows.set(options.key(item), item);
      }
      loaded.set([...rows.values()]);
      nextCursor.set(value.nextCursor);
      asOf.set(value.asOf);
    });
  });

  const refresh = (): void => {
    const first = cursor() === undefined;
    reset();
    if (first && query()) {
      page.reload();
    }
  };

  return {
    items: computed(() => (denied() ? [] : loaded())),
    nextCursor: nextCursor.asReadonly(),
    asOf: asOf.asReadonly(),
    loading: computed(() => page.isLoading()),
    error: computed(() => page.error()),
    denied,
    isQuery: (candidate): boolean => sameCreditQuery(query(), candidate),
    setQuery: (next): void => {
      if (sameCreditQuery(next, query())) {
        return;
      }
      // An undefined request leaves the last answer in place: drop it, so it is never shown.
      if (!next) {
        page.set(undefined);
      }
      query.set(next);
      reset();
    },
    more: (): void => {
      const next = nextCursor();
      if (!page.isLoading() && !page.error() && next !== null) {
        cursor.set(next);
      }
    },
    refresh,
    retry: (): void => {
      if (httpStatusOf(page.error()) === STATUS_INVALID) {
        refresh();
      } else {
        page.reload();
      }
    },
  };
}

/** A history list: one per view, each with its own cursor. */
export type AdminCreditHistoryList = CreditCursorList<AdminCreditHistoryQuery, AdminCreditMovement>;

/** The list of physical attempts. */
export type AdminCreditCallsList = CreditCursorList<AdminCreditCallsQuery, CreditPhysicalCall>;

/**
 * Page-local cursors of the ADMIN credits screen. Each view of the history and the physical
 * attempts keep their own cursor and rows, so switching tabs never mixes or restarts another one;
 * changing the account, the period or the filters of a list starts that list again.
 */
export const AdminAiCreditCursorStore = signalStore(
  withProps(() => {
    const service = inject(AdminAiCreditsService);
    const history = (): AdminCreditHistoryList =>
      createCreditCursorList<AdminCreditHistoryQuery, AdminCreditMovement, AdminCreditHistory>({
        load: request => service.historyResource(request),
        key: item => item.id,
        // Only a page of the account and view on display is accepted.
        accepts: (page, query) =>
          page.courseCohortId === query.courseCohortId &&
          page.studentId === query.studentId &&
          page.view === query.view,
      });
    return {
      movements: history(),
      reservations: history(),
      events: history(),
      calls: createCreditCursorList<
        AdminCreditCallsQuery,
        CreditPhysicalCall,
        CreditPhysicalCallPage
      >({
        load: request => service.callsResource(request),
        key: item => item.attemptId,
        // The page does not repeat its filters; the resource only answers the query on display.
        accepts: () => true,
      }),
    };
  }),
  withMethods(store => ({
    /**
     * List of one view of the history.
     *
     * @param view view to read.
     * @returns its list.
     */
    history(view: AdminCreditHistoryView): AdminCreditHistoryList {
      switch (view) {
        case 'MOVEMENTS':
          return store.movements;
        case 'RESERVATIONS':
          return store.reservations;
        case 'EVENTS':
          return store.events;
      }
    },
  })),
);
