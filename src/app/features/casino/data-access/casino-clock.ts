import { DestroyRef, Signal, inject, signal } from '@angular/core';

/** How often room open/closed states are re-evaluated against the schedule. */
export const CASINO_CLOCK_PERIOD_MS = 30_000;

/**
 * A `now` signal that ticks every 30 s while the calling component lives, so a room that opens
 * or closes while the page is on screen updates its badge and Play action without a reload.
 * Must run in an injection context.
 */
export function casinoNow(): Signal<Date> {
  const now = signal(new Date());
  const timer = setInterval(() => now.set(new Date()), CASINO_CLOCK_PERIOD_MS);
  inject(DestroyRef).onDestroy(() => clearInterval(timer));
  return now.asReadonly();
}
