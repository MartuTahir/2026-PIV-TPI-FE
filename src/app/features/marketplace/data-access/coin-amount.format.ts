import { I18nPort } from '../../../core/i18n';

/** One formatter per locale: building an `Intl.NumberFormat` is far costlier than using it. */
const formats = new Map<string, Intl.NumberFormat>();

/**
 * A coin amount grouped by thousands in the active language: "123.456.789" in Spanish
 * (`es-AR`) and "123,456,789" in English. It reads `locale()`, so a template or `computed`
 * calling it follows a language change.
 * @param i18n translation port, read in the active language
 * @param amount the amount of coins
 * @returns the formatted amount, without unit
 */
export function formatCoinAmount(i18n: I18nPort, amount: number): string {
  const locale = i18n.locale();
  let format = formats.get(locale);
  if (!format) {
    format = new Intl.NumberFormat(locale);
    formats.set(locale, format);
  }
  return format.format(amount);
}
