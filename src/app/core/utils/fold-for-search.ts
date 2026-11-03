/**
 * A text folded for searching: without accents or other combining marks, in lower case and
 * without surrounding spaces, so "  Programación " and "programacion" compare equal.
 *
 * The one fold every search box and list filter uses. A slug, a file name or a key that must
 * match the backend has its own rules: it does not use this.
 * @param text the text to fold
 * @returns the folded text
 */
export function foldForSearch(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}
