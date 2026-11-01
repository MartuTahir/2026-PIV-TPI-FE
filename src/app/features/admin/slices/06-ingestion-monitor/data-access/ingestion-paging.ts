import { computed, linkedSignal, Signal, WritableSignal } from '@angular/core';

import { GenericSelectOption } from '@2026-p4-fe/ui';

import { INGESTION_PAGE_SIZES } from './ingestion-monitor.model';

/** The rows-per-page choices, as the select reads them; the number says it in every language. */
export function pageSizeOptions(): GenericSelectOption[] {
  return INGESTION_PAGE_SIZES.map(size => ({ value: String(size), label: String(size) }));
}

/** The period a list reads: from inclusive, to exclusive, both as ISO instants to the second. */
export interface IngestionWindow {
  from: string;
  to: string;
}

/**
 * The window a list asks for. The first page follows the moving period; a later page keeps the
 * window the first page last used, `to` included, so a row received meanwhile does not shift the
 * offsets and repeat a row. Going back to the first page (a filter or the period changed) follows
 * the period again.
 */
export function stableWindow(
  window: () => IngestionWindow,
  page: () => number,
): WritableSignal<IngestionWindow> {
  return linkedSignal<{ window: IngestionWindow; page: number }, IngestionWindow>({
    source: () => ({ window: window(), page: page() }),
    computation: (current, previous) =>
      current.page === 0 || previous === undefined ? current.window : previous.value,
  });
}

/**
 * The page on screen for the query named by `key`. A reload of the same query, even a failed one,
 * keeps the last page; another query (filters, page or period) never shows the rows of the old one,
 * neither while it loads nor when its request fails.
 */
export function pageOfQuery<T>(
  key: () => string,
  value: () => T | undefined,
): Signal<T | undefined> {
  // `stale` is what the resource held when the query changed: it answered the old query, so it is
  // not shown until a different response arrives.
  const state = linkedSignal<
    { key: string; value: T | undefined },
    { page: T | undefined; stale: T | undefined }
  >({
    source: () => ({ key: key(), value: value() }),
    computation: (current, previous) => {
      if (previous === undefined) {
        return { page: current.value, stale: undefined };
      }
      if (current.key !== previous.source.key) {
        return { page: undefined, stale: current.value };
      }
      if (current.value !== undefined && current.value !== previous.value.stale) {
        return { page: current.value, stale: undefined };
      }
      return previous.value;
    },
  });
  return computed(() => state().page);
}
