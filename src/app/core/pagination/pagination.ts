import { signal, type WritableSignal } from '@angular/core';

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
