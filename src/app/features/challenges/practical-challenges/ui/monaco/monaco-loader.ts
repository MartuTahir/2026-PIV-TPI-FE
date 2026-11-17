import type { MonacoCore } from './monaco-setup';

/** The one load of Monaco, shared by every editor; dropped when it fails so a later editor retries. */
let pending: Promise<MonacoCore> | undefined;

/**
 * Loads Monaco, its languages and its workers the first time an editor opens (#2723). The core and
 * the language definitions are a chunk of their own, so a screen without an editor never
 * downloads them. Every caller gets the same promise.
 * @returns Monaco, ready to create editors
 */
export function loadMonaco(): Promise<MonacoCore> {
  pending ??= import('./monaco-setup').then(
    module => module.default,
    (error: unknown) => {
      pending = undefined;
      throw error;
    },
  );
  return pending;
}
