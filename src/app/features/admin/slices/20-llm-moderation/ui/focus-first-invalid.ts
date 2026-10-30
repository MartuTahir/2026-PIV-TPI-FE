/**
 * After a save that failed validation, moves the focus to the first field marked invalid inside
 * `host` once the errors have rendered, so keyboard and screen reader users land on what to fix
 * (accessibility skill: errors take the focus).
 *
 * @param host element that holds the form
 */
export function focusFirstInvalid(host: HTMLElement): void {
  setTimeout(() => host.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}
