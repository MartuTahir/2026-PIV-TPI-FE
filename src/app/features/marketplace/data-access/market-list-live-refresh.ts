import { Signal, computed, linkedSignal } from '@angular/core';

/**
 * How often student marketplace lists (catalog, collaborative goals, chests, dashboard teasers)
 * read their data again in the background, so changes made by professors or classmates
 * show up without reloading the page.
 */
export const MARKET_LIST_POLL_MS = 15_000;

/** Resource surface read by {@link retainedResource}. */
export interface ReadableResource<T> {
  hasValue(): boolean;
  value(): T | undefined;
  isLoading(): boolean;
  error(): unknown;
}

/**
 * View of a polled resource that retains the last successful value for the current scope.
 *
 * A background reload (in flight or failed) keeps the last good data on screen so the list
 * never flickers into an error state or skeletons on a transient failure. Both `isFirstLoading`
 * and `initialError` are only active while no successful value has arrived for the current scope.
 */
export interface RetainedResource<T> {
  /** Last value that loaded cleanly in the current scope, or `undefined` before the first one. */
  readonly value: Signal<T | undefined>;
  /** True only while loading with no previous good value in the current scope. */
  readonly isFirstLoading: Signal<boolean>;
  /** Current error only when there is no previous good value in the current scope. */
  readonly initialError: Signal<unknown>;
}

/**
 * Keeps the last successful value of `source` for the active `scope`, surviving both in-flight
 * background reloads and transient reload errors. Starts over when `scope` changes.
 */
export function retainedResource<T>(
  source: ReadableResource<T>,
  scope: () => unknown,
): RetainedResource<T> {
  const value = linkedSignal<{ scope: unknown; value: T | undefined }, T | undefined>({
    // Resource.value() throws while in error state: only read it when error() is absent and hasValue() holds.
    source: () => ({
      scope: scope(),
      value: !source.error() && source.hasValue() ? source.value() : undefined,
    }),
    computation: (next, previous) => {
      if (next.value !== undefined) return next.value;
      return previous && previous.source.scope === next.scope ? previous.value : undefined;
    },
  });

  const isFirstLoading = computed(() => source.isLoading() && value() === undefined);
  const initialError = computed(() => (value() === undefined ? source.error() : undefined));

  return { value: value.asReadonly(), isFirstLoading, initialError };
}
