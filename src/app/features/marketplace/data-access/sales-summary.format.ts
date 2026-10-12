import { I18nPort, LangCode } from '../../../core/i18n';

import { MARKETPLACE_ITEM_TYPES } from './marketplace.models';
import { describeItemType } from './offer-effect.text';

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

/**
 * Name to show for an offer. The backend names an offer without a custom name
 * after its item type (`SHIELD`), so that code becomes the type's name in the active language.
 * @param i18n translation port, read in the active language
 * @param name the name the backend sends
 * @returns the name to show
 */
export function offerDisplayName(i18n: I18nPort, name: string): string {
  const itemType = MARKETPLACE_ITEM_TYPES.find(type => type === name);
  return itemType ? describeItemType(i18n, itemType) : name;
}
