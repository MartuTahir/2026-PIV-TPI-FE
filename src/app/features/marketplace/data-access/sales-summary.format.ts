import { LangCode } from '../../../core/i18n';

/**
 * Number format of the active language. Spanish uses `es-AR` because the plain
 * `es` locale does not group four-digit numbers (it prints 7150, not 7.150).
 */
export function salesNumberFormat(lang: LangCode): Intl.NumberFormat {
  return new Intl.NumberFormat(lang === 'es' ? 'es-AR' : lang);
}

/** Lower-cased, trimmed and without accents, so "reforzado" finds "Reforzádo". */
export function normalizeSearch(text: string | null | undefined): string {
  return (text ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}
