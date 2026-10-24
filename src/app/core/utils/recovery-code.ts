/** A recovery code: ten letters or digits, with an optional hyphen in the middle. */
export const RECOVERY_CODE = /^[A-Za-z0-9]{5}-?[A-Za-z0-9]{5}$/;

/** The most a recovery code can have: ten characters and the optional hyphen. */
export const RECOVERY_CODE_MAX_LENGTH = 11;

/** What was typed, without whitespace and in capitals, as the codes are printed. */
export function tidyRecoveryCode(value: string): string {
  return value.replace(/\s/g, '').toUpperCase();
}
