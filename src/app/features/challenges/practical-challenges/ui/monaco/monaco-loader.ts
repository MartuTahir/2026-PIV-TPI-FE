import { InjectionToken } from '@angular/core';

import type { MonacoCore } from './monaco-setup';

/** Creates a shared, retryable lazy loader for an asynchronously imported module. */
export function createMonacoLoader<T>(
  importModule: () => Promise<{ default: T }>,
): () => Promise<T> {
  let pending: Promise<T> | undefined;

  return () => {
    pending ??= importModule().then(
      module => module.default,
      (error: unknown) => {
        pending = undefined;
        throw error;
      },
    );
    return pending;
  };
}

/**
 * Loads Monaco, its languages and its workers the first time an editor opens (#2723). The core and
 * the language definitions are a chunk of their own, so a screen without an editor never
 * downloads them. Every caller gets the same promise.
 * @returns Monaco, ready to create editors
 */
export const loadMonaco = createMonacoLoader(() => import('./monaco-setup'));

/** Injection seam so editor components can cover failed downloads without module mocks. */
export const MONACO_LOADER = new InjectionToken<() => Promise<MonacoCore>>('MONACO_LOADER', {
  factory: (): (() => Promise<MonacoCore>) => loadMonaco,
});
