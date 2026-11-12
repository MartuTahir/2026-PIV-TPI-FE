import { WritableSignal, effect, signal, untracked } from '@angular/core';

/**
 * How long a save failure stays above the offer form before it closes by itself. Twice the usual
 * 5 s of a toast: the notice carries a sentence and a retry button that have to be read first, and
 * the wait stops while the pointer or the keyboard focus is on it.
 */
export const SAVE_ERROR_AUTO_DISMISS_MS = 10_000;

/**
 * Clears a notice by itself after a delay. Create it as a field of the page (it needs an injection
 * context). Every new notice restarts the wait, and the pending timer dies with the page.
 */
export class AutoDismiss {
  private readonly paused = signal(false);

  constructor(
    private readonly notice: WritableSignal<string | undefined>,
    delayMs = SAVE_ERROR_AUTO_DISMISS_MS,
  ) {
    effect(onCleanup => {
      if (this.notice() === undefined) {
        // The notice left with the pointer still on it: the next one must not start paused.
        untracked(() => this.paused.set(false));
        return;
      }
      if (this.paused()) return;
      const timer = setTimeout(() => this.notice.set(undefined), delayMs);
      onCleanup(() => clearTimeout(timer));
    });
  }

  /** The pointer or the focus entered the notice: it stays while the person is on it. */
  pause(): void {
    this.paused.set(true);
  }

  /** The pointer or the focus left the notice: the wait starts over. */
  resume(): void {
    this.paused.set(false);
  }

  /** Closes the notice now. */
  dismiss(): void {
    this.notice.set(undefined);
  }
}
