import { DOCUMENT, DestroyRef, inject } from '@angular/core';

/**
 * How often the audit asks for its history again while it is on screen. No service pushes audit
 * events, so the screen refreshes itself: a change made elsewhere shows within this time.
 */
export const AUDIT_REFRESH_MS = 10_000;

/**
 * Calls `reload` every {@link AUDIT_REFRESH_MS} while the browser tab is visible, and at once when
 * it is shown again; a hidden tab asks nothing. It stops when the caller is destroyed. Call it from
 * an injection context (a constructor or a field initializer).
 *
 * @param reload asks for the history again, keeping what is on screen while it arrives
 */
export function refreshWhileVisible(reload: () => void): void {
  const document = inject(DOCUMENT);
  const whenVisible = (): void => {
    if (!document.hidden) {
      reload();
    }
  };
  const timer = setInterval(whenVisible, AUDIT_REFRESH_MS);
  document.addEventListener('visibilitychange', whenVisible);
  inject(DestroyRef).onDestroy(() => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', whenVisible);
  });
}
