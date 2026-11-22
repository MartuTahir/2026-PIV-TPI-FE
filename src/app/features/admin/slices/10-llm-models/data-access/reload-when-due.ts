import { DestroyRef, effect, inject, signal } from '@angular/core';

/** `setTimeout` holds at most 2^31 - 1 ms (about 24.8 days); a later instant waits in steps. */
const MAX_TIMER_MS = 2_147_483_647;
/** Read a little after the instant, so the server has already applied the change. */
export const AFTER_DUE_MS = 2_000;

/**
 * Reads a screen again when a scheduled change it shows comes into force: once the nearest future
 * instant passes, and when the tab is shown again after one passed while it was hidden (browsers
 * hold back the timers of hidden tabs). An instant already past is not waited for, so a server
 * that still reports it does not start a loop. Call it in an injection context.
 *
 * @param instants the ISO instants the screen shows as "cambia el …"; empty ones are skipped
 * @param reload what reads the screen again
 */
export function reloadWhenDue(
  instants: () => readonly (string | null | undefined)[],
  reload: () => void,
): void {
  const parsed = (): number[] =>
    instants()
      .map(instant => (instant ? Date.parse(instant) : Number.NaN))
      .filter(time => Number.isFinite(time));
  // Bumped when a capped wait ends without the instant: the effect then waits again.
  const step = signal(0);
  let checkedAt = Date.now();

  effect(onCleanup => {
    step();
    const now = Date.now();
    const next = Math.min(...parsed().filter(time => time > now));
    if (!Number.isFinite(next)) return;
    const wait = next - now + AFTER_DUE_MS;
    const handle = setTimeout(
      () => {
        if (wait > MAX_TIMER_MS) {
          step.update(value => value + 1);
          return;
        }
        checkedAt = Date.now();
        reload();
      },
      Math.min(wait, MAX_TIMER_MS),
    );
    onCleanup(() => clearTimeout(handle));
  });

  if (typeof document === 'undefined') return;
  const onVisibilityChange = (): void => {
    if (document.visibilityState !== 'visible') return;
    const now = Date.now();
    const passed = parsed().some(time => time > checkedAt && time <= now);
    checkedAt = now;
    if (passed) reload();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  inject(DestroyRef).onDestroy(() =>
    document.removeEventListener('visibilitychange', onVisibilityChange),
  );
}
