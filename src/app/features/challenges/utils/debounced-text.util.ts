import { Signal, effect, signal } from '@angular/core';

/** Pause after the last keystroke before typed text is considered final. */
export const TEXT_DEBOUNCE_MS = 300;

/**
 * Text of `source`, trimmed, once it stops changing for `delayMs`.
 *
 * Typing is applied after the pause; clearing is applied at once, so emptying a field never
 * leaves a stale filter on screen. Call it in an injection context (a field initializer).
 *
 * @param source signal-like getter of the text being typed
 * @param delayMs pause, in milliseconds, before non-empty text is applied
 * @returns read-only signal with the applied text; starts empty
 */
export function debouncedText(source: () => string, delayMs = TEXT_DEBOUNCE_MS): Signal<string> {
  const applied = signal('');
  effect(onCleanup => {
    const typed = source().trim();
    if (typed === applied()) {
      return;
    }
    if (typed === '') {
      applied.set('');
      return;
    }
    const timer = setTimeout(() => applied.set(typed), delayMs);
    onCleanup(() => clearTimeout(timer));
  });
  return applied.asReadonly();
}
