/**
 * Lower case without accents, so "programacion" finds "Programación": the way every local search of
 * the app compares texts.
 * @param text the text to compare
 * @returns the same text, lower case and without diacritics
 */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
