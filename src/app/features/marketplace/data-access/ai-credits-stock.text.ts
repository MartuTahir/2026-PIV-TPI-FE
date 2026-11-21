import { I18nPort } from '../../../core/i18n';

/**
 * Availability line for an AI credits offer, based on the quota held by LLM.
 * @param i18n translation port, read in the active language
 * @param packages packages left; `undefined` or `null` when LLM could not be asked
 * @returns the quota availability text and whether it should be emphasized as urgent
 */
export function aiCreditsStock(
  i18n: I18nPort,
  packages: number | null | undefined,
): { text: string; urgent: boolean } {
  if (packages == null) {
    return { text: i18n.t('marketplace.shop.stockQuotaUnknown'), urgent: false };
  }
  if (packages <= 0) {
    return { text: i18n.t('marketplace.shop.aiCreditsSoldOut'), urgent: true };
  }
  return {
    text: i18n.t(
      packages === 1
        ? 'marketplace.shop.aiCreditsPackageLeftOne'
        : 'marketplace.shop.aiCreditsPackagesLeft',
      { n: packages },
    ),
    urgent: false,
  };
}
