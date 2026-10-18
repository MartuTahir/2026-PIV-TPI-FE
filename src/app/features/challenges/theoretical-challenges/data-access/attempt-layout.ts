/**
 * How the classic attempt lays its questions out (HU101): one at a time (`cards`) or all of them
 * one under the other (`list`). Only visual: the answers, the autosave and the grade are the same.
 * The values are the kit's `GenericViewToggle` modes.
 */
export type AttemptLayout = 'cards' | 'list';

/** Where the layout the student picked last is remembered between attempts (HU101). */
export const PREFERRED_LAYOUT_KEY = 'tc.preferred-layout';

/** The session key where the student's layout for one attempt is kept, so a reload stays on it. */
export const layoutKey = (attemptId: string): string => `tc.attempt-layout.${attemptId}`;

const isLayout = (value: string | null): value is AttemptLayout =>
  value === 'cards' || value === 'list';

/**
 * The layout of an attempt: the one picked in this attempt, else the one the student used last in
 * any attempt, else one question at a time. Without storage (private window, blocked site data)
 * it is always one question at a time.
 * @param attemptId the attempt
 * @returns the layout to show
 */
export function readAttemptLayout(attemptId: string): AttemptLayout {
  try {
    const own = sessionStorage.getItem(layoutKey(attemptId));
    if (isLayout(own)) return own;
    const preferred = localStorage.getItem(PREFERRED_LAYOUT_KEY);
    return isLayout(preferred) ? preferred : 'cards';
  } catch {
    return 'cards';
  }
}

/**
 * Remembers the layout the student picked, for this attempt and as the first one of the next.
 * @param attemptId the attempt
 * @param layout    the picked layout
 */
export function storeAttemptLayout(attemptId: string, layout: AttemptLayout): void {
  try {
    sessionStorage.setItem(layoutKey(attemptId), layout);
    localStorage.setItem(PREFERRED_LAYOUT_KEY, layout);
  } catch {
    // Without storage the choice only lasts while the page is open.
  }
}
