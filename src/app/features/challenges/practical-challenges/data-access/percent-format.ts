/**
 * Writes a percentage with the separators of the active language ("63,64" in Spanish), up to two
 * decimals.
 * @param locale locale of the active language
 * @returns the formatter
 */
export function percentFormatter(locale: string): (value: number) => string {
  const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  return value => numbers.format(value);
}
