/**
 * Moves the focus to the first field marked `aria-invalid="true"` inside `host`. Meant for the
 * `onInvalid` callback of Signal Forms' `submit()`, so a keyboard or screen reader user lands on
 * the first error instead of searching for it.
 *
 * The focus moves in a microtask because the kit sets `aria-invalid` after the submit marks the
 * fields as touched and the view re-renders.
 *
 * @param host element that contains the form, e.g. the component host.
 */
export function focusFirstInvalid(host: ParentNode): void {
  queueMicrotask(() => host.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}
