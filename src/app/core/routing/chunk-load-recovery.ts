import { NavigationError } from '@angular/router';

/** Window of time in which a second chunk failure for the same address is not reloaded again. */
const RELOAD_GUARD_MS = 15_000;
const RELOAD_GUARD_KEY = 'tpi.chunk-reload';

/** Messages the browsers give when the file of a lazy route is gone (a deploy replaced it). */
const CHUNK_LOAD_MESSAGES = [
  'failed to fetch dynamically imported module',
  'error loading dynamically imported module',
  'importing a module script failed',
  'unable to preload css',
];

/**
 * Whether an error is the browser failing to download the file of a lazy route. After a deploy the
 * chunks the open tab knows no longer exist, so every lazy navigation fails until the page reloads.
 * @param error value a navigation rejected with
 */
export function isChunkLoadError(error: unknown): boolean {
  if (error instanceof Error && error.name === 'ChunkLoadError') return true;
  const message = (
    error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  ).toLowerCase();
  return CHUNK_LOAD_MESSAGES.some(fragment => message.includes(fragment));
}

/** The pieces of the browser the recovery needs, injectable so a test needs no real reload. */
export interface ChunkReloadEnvironment {
  readonly now: () => number;
  readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  readonly reload: (url: string) => void;
}

/**
 * Reloads the page at the address a navigation failed to reach, once. The failed navigation would
 * otherwise do nothing visible (a button that seems dead); a fresh page knows the current chunks.
 * A second failure for the same address inside the guard window is not reloaded, so a chunk that
 * is really missing cannot loop.
 * @param error value the navigation rejected with
 * @param url address the navigation was heading to
 * @param environment browser pieces used to guard and perform the reload
 * @returns true when the page is being reloaded
 */
export function reloadOnChunkLoadError(
  error: unknown,
  url: string,
  environment: ChunkReloadEnvironment,
): boolean {
  if (!isChunkLoadError(error)) return false;
  const now = environment.now();
  try {
    const last = environment.storage?.getItem(RELOAD_GUARD_KEY);
    if (last) {
      const [lastUrl, lastAt] = last.split('|');
      if (lastUrl === url && now - Number(lastAt) < RELOAD_GUARD_MS) return false;
    }
    environment.storage?.setItem(RELOAD_GUARD_KEY, `${url}|${now}`);
  } catch {
    // Without storage the guard is unavailable: reloading once is still better than a dead click.
  }
  environment.reload(url);
  return true;
}

/**
 * Router error handler: a lazy route whose chunk is stale reloads the page at that address; any
 * other failure keeps the router's default behavior (the navigation rejects with the error).
 * @param failure the router's navigation error
 */
export function recoverFromChunkLoadError(failure: NavigationError): void {
  const reloaded = reloadOnChunkLoadError(failure.error, failure.url, {
    now: () => Date.now(),
    storage: safeSessionStorage(),
    reload: url => window.location.assign(url),
  });
  if (!reloaded) throw failure.error;
}

function safeSessionStorage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
