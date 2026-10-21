import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject } from '@angular/core';

/** How often a live screen reads its data again: often enough to feel real time, silently. */
export const DEFAULT_POLL_MS = 5_000;

/** Options of {@link pollEvery}. */
export interface PollOptions {
  /** Milliseconds between reads; {@link DEFAULT_POLL_MS} when omitted. */
  intervalMs?: number;
  /** Whether a read is still running; while it is, the tick is skipped so reads never pile up. */
  isBusy?: () => boolean;
}

/**
 * Reads a screen's data again on a timer for as long as the screen lives, without telling the user:
 * no button, no message. Call it in an injection context (a constructor or a field initialiser).
 *
 * While the tab is hidden nobody looks at the screen, so the ticks are skipped and the data is read
 * again as soon as the tab comes back. A tick that finds the previous read still running is skipped.
 * The timer and the tab listener are dropped when the context is destroyed.
 *
 * @param reload reads the data again; it should keep what is on screen while it runs, so a
 *   background read never flashes a loading state.
 * @param options interval and busy check.
 */
export function pollEvery(reload: () => void, options: PollOptions = {}): void {
  const document = inject(DOCUMENT);
  const destroyRef = inject(DestroyRef);
  let skippedWhileHidden = false;

  const timer = setInterval(() => {
    if (document.visibilityState === 'hidden') {
      skippedWhileHidden = true;
      return;
    }
    if (!options.isBusy?.()) {
      reload();
    }
  }, options.intervalMs ?? DEFAULT_POLL_MS);

  const onVisibilityChange = (): void => {
    if (document.visibilityState === 'visible' && skippedWhileHidden) {
      skippedWhileHidden = false;
      // A read still running will deliver fresh data, and the next tick covers the rest.
      if (!options.isBusy?.()) {
        reload();
      }
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  destroyRef.onDestroy(() => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  });
}
