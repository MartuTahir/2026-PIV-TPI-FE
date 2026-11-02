import { AbstractControl, ValidationErrors } from '@angular/forms';

/** Same limits as users-service (`AccountFieldLimits`). Client-side checks are UX only. */
export const NAMES_MAX_LENGTH = 100;
export const LEGAJO_MAX_LENGTH = 20;

/** BCrypt stops at 72 bytes (`PasswordPolicy`), and an accented letter takes more than one. */
const PASSWORD_MAX_BYTES = 72;

/**
 * Not a native `maxlength`: that one cuts a pasted password without saying so, and the person
 * would keep the full one in their password manager.
 */
export function passwordFitsLimit(control: AbstractControl<string>): ValidationErrors | null {
  const bytes = new TextEncoder().encode(control.value.trim()).length;
  return bytes > PASSWORD_MAX_BYTES ? { passwordTooLong: true } : null;
}
