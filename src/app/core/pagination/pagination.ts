import { linkedSignal, signal, type WritableSignal } from '@angular/core';

/**
 * Items per page of every paginated list of the platform. Cards are a multi-column grid, so they
 * take a bigger page than a list.
 * Values confirmed by the UI standardization audit (docs/audits/ui-standardization, 03-pagination).
 */
export const PAGE_SIZE = { cards: 12, dense: 20, list: 10 } as const;

/** Which layout a page size is for: `list`, `dense` (data-heavy tables) or `cards`. */
export type PageSizeKind = keyof typeof PAGE_SIZE;

/**
 * Rows-per-page choices the user can pick in the pager, one shared set per layout. The first
 * option is always the default size of that layout. Narrow pagers (drawers, modals, pickers) keep
 * `[pageSizeOptions]="[]"`. Typed as mutable `number[]` because that is what the kit inputs take;
 * never mutate these arrays.
 */
export const PAGE_SIZE_OPTIONS: Readonly<Record<PageSizeKind, number[]>> = {
  cards: [12, 24, 48],
  dense: [20, 50, 100],
  list: [10, 20, 50],
};

/** Biggest page size a user can pick or type; the backend caps its pages at this value. */
export const MAX_PAGE_SIZE = 100;

/** Storage key prefix where a screen's chosen rows-per-page size is remembered across reloads. */
export const PAGE_SIZE_STORAGE_PREFIX = 'tpi.pageSize';

/**
 * Reads a page size typed by the user or found in a URL.
 * @param raw a number or a numeric string
 * @param fallback size returned when `raw` is not an integer in `1..MAX_PAGE_SIZE`
 * @returns the integer size, or `fallback`
 */
export function parsePageSize(raw: unknown, fallback: number): number {
  const value = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAX_PAGE_SIZE
    ? value
    : fallback;
}

const UUID_SEGMENT_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Normalizes a route pathname so dynamic entity identifiers (`/o/:orgSlug`, numeric IDs, UUIDs,
 * or slugged IDs with digits like `cohort-1`) collapse to a canonical template path.
 *
 * @param pathname raw `location.pathname`
 * @returns canonical path (e.g. `/courses/:id/attempts`), or `'/'` when at root
 */
export function normalizePageSizePath(pathname: string): string {
  const stripped = pathname.replace(/^\/o\/[^/]+(?=\/|$)/, '') || '/';
  const segments = stripped.split('/').filter(Boolean);
  if (segments.length === 0) return '/';
  const normalized = segments.map(segment =>
    /\d/.test(segment) || UUID_SEGMENT_RE.test(segment) ? ':id' : segment,
  );
  return `/${normalized.join('/')}`;
}

function resolvePageSizeStorageKey(fallback: number, key?: string): string | null {
  if (key) {
    return key.startsWith(PAGE_SIZE_STORAGE_PREFIX) ? key : `${PAGE_SIZE_STORAGE_PREFIX}.${key}`;
  }
  if (typeof location === 'undefined' || !location.pathname) return null;
  const path = normalizePageSizePath(location.pathname);
  if (path === '/') return null;
  return `${PAGE_SIZE_STORAGE_PREFIX}:${path}:${fallback}`;
}

/**
 * Reads the rows-per-page size remembered in `localStorage` for a screen or profile, or returns
 * `fallback` when none was saved or the stored value is outside `1..MAX_PAGE_SIZE`.
 *
 * @param fallback default size of the list (`PAGE_SIZE.list`, `PAGE_SIZE.dense` or `PAGE_SIZE.cards`)
 * @param key optional storage key suffix (defaults to the normalized pathname + fallback)
 */
export function readPersistedPageSize(fallback: number, key?: string): number {
  const storageKey = resolvePageSizeStorageKey(fallback, key);
  if (!storageKey) return fallback;
  try {
    const stored = localStorage.getItem(storageKey);
    return parsePageSize(stored, fallback);
  } catch {
    return fallback;
  }
}

/**
 * Saves the rows-per-page size chosen by the user in `localStorage` so a page reload (`F5`) keeps it.
 *
 * @param size chosen page size (only integers in `1..MAX_PAGE_SIZE` are persisted)
 * @param fallback default size of the list, used to derive the storage key when `key` is omitted
 * @param key optional storage key suffix
 */
export function persistPageSize(
  size: number,
  fallback: number = PAGE_SIZE.list,
  key?: string,
): void {
  const storageKey = resolvePageSizeStorageKey(fallback, key);
  if (!storageKey) return;
  const valid = parsePageSize(size, 0);
  if (valid === 0) return;
  try {
    localStorage.setItem(storageKey, String(valid));
  } catch {
    // Persistence is optional (e.g. private browsing or quota exceeded).
  }
}

/**
 * Writable signal of the rows-per-page size of a list that initializes from `localStorage` and
 * persists every valid `.set()` or `.update()` across reloads (`F5`).
 *
 * @param fallback default size when nothing is stored (`PAGE_SIZE.list`, `PAGE_SIZE.dense`, `PAGE_SIZE.cards`)
 * @param key optional storage key suffix to scope the preference
 */
export function persistedPageSize(fallback: number, key?: string): WritableSignal<number> {
  const inner = signal<number>(readPersistedPageSize(fallback, key));
  const originalSet = inner.set.bind(inner);
  inner.set = (value: number): void => {
    const next = parsePageSize(value, fallback);
    originalSet(next);
    persistPageSize(next, fallback, key);
  };
  inner.update = (updater: (value: number) => number): void => {
    inner.set(updater(inner()));
  };
  return inner;
}

/**
 * Writable signal of the rows-per-page size of a screen that switches between `'cards'` and `'list'`
 * views: each view remembers its own chosen size in `localStorage` across reloads (`F5`).
 *
 * @param view reactive getter of the active view (`'cards'` or `'list'`)
 * @param key optional storage key suffix to scope the preference
 */
export function persistedViewPageSize(
  view: () => 'cards' | 'list',
  key?: string,
): WritableSignal<number> {
  const fallbackOf = (): number => (view() === 'list' ? PAGE_SIZE.list : PAGE_SIZE.cards);
  const keyOf = (): string | undefined => (key ? `${key}.${view()}` : undefined);
  const inner = linkedSignal<number>(() => readPersistedPageSize(fallbackOf(), keyOf()));
  const originalSet = inner.set.bind(inner);
  inner.set = (value: number): void => {
    const fallback = fallbackOf();
    const next = parsePageSize(value, fallback);
    originalSet(next);
    persistPageSize(next, fallback, keyOf());
  };
  inner.update = (updater: (value: number) => number): void => {
    inner.set(updater(inner()));
  };
  return inner;
}

/**
 * Raw Spring Data page as the services of this backend return it: `content` plus flat counters.
 * It is NOT the `data`/`pagination.totalItems` envelope of `PaginatedResponse`. `page` is zero-based.
 */
export interface SpringPage<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/**
 * Spring `PagedModel` (Spring Data 3.3+): the counters live in a nested `page` object.
 * Convert it with {@link toSpringPage} so the screen only knows one shape.
 */
export interface SpringPagedModel<T> {
  readonly content: readonly T[];
  readonly page: {
    readonly number: number;
    readonly size: number;
    readonly totalElements: number;
    readonly totalPages: number;
  };
}

/**
 * @param model a nested Spring `PagedModel`
 * @returns the same page in the flat {@link SpringPage} shape
 */
export function toSpringPage<T>(model: SpringPagedModel<T>): SpringPage<T> {
  return {
    content: [...model.content],
    page: model.page.number,
    size: model.page.size,
    totalElements: model.page.totalElements,
    totalPages: model.page.totalPages,
  };
}

/**
 * @param totalElements items across all pages
 * @param pageSize items per page
 * @returns the zero-based index of the last page; 0 when there are no items or the size is invalid
 */
export function lastPageIndex(totalElements: number, pageSize: number): number {
  if (!(totalElements > 0) || !(pageSize > 0)) return 0;
  return Math.ceil(totalElements / pageSize) - 1;
}

/**
 * @param pageIndex zero-based page, as the kit and the backend count it
 * @returns the one-based page number shown in the URL
 */
export function toUrlPage(pageIndex: number): number {
  return pageIndex + 1;
}

/**
 * @param raw the `page` query parameter, one-based
 * @returns the zero-based page; a missing, non-numeric or lower-than-1 value is the first page
 */
export function fromUrlPage(raw: string | number | null | undefined): number {
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === 'string' && raw.trim() === '') return 0;
  const num = typeof raw === 'number' ? raw : Number(raw);
  return Number.isInteger(num) && num >= 1 ? num - 1 : 0;
}

/** Page and size of a paginated list, as signals a screen can bind to `GenericPagination`. */
export interface PageState {
  /** Zero-based current page. */
  readonly page: WritableSignal<number>;
  /** Items per page. */
  readonly size: WritableSignal<number>;
  /** Back to the first page, e.g. when a filter or the search changes. */
  reset(): void;
  /** Changes the page size and goes back to the first page. */
  setSize(size: number): void;
  /** Pulls the page back to the last one that exists, e.g. after the last item of a page is deleted. */
  clampTo(totalElements: number): void;
}

/**
 * @param initialSize items per page at the start
 * @returns the page state of one list
 */
export function pageState(initialSize: number = PAGE_SIZE.list): PageState {
  const page = signal(0);
  const size = signal(initialSize);
  return {
    page,
    size,
    reset: () => page.set(0),
    setSize: (next: number): void => {
      size.set(next);
      page.set(0);
    },
    clampTo: (totalElements: number): void => {
      const last = lastPageIndex(totalElements, size());
      if (page() > last) page.set(last);
    },
  };
}
