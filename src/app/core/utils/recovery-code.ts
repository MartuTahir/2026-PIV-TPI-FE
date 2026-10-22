/** A recovery code: ten letters or digits, with an optional hyphen in the middle. */
export const RECOVERY_CODE = /^[A-Za-z0-9]{5}-?[A-Za-z0-9]{5}$/;

/** What was typed, without whitespace and in capitals, as the codes are printed. */
export function tidyRecoveryCode(value: string): string {
  return value.replace(/\s/g, '').toUpperCase();
}
