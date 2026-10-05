/**
 * Catalog figures of one cohort, as returned by tpi-market
 * `GET /api/market/courses/catalog/summary`.
 */
export interface CohortCatalogSummary {
  readonly courseId: string;
  /** Offers the students see in the storefront: active and not expired. */
  readonly activeOffers: number;
  /** Offers paused by the professor or expired. */
  readonly inactiveOffers: number;
  /** Last change to any offer, `yyyy-MM-ddTHH:mm:ss` local time; null without offers. */
  readonly lastUpdatedAt: string | null;
}

/**
 * Summary state handed to a cohort card: the figures, `null` when they could
 * not be obtained (request failed, or the cohort was left out of the answer),
 * or `undefined` while they are still loading.
 */
export type CohortCatalogSummaryState = CohortCatalogSummary | null | undefined;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** `3 ofertas activas`, `1 oferta activa`, `Sin ofertas publicadas`. */
export function activeOffersLabel(activeOffers: number): string {
  if (activeOffers <= 0) {
    return 'Sin ofertas publicadas';
  }
  return activeOffers === 1 ? '1 oferta activa' : `${activeOffers} ofertas activas`;
}

/** `1 pausada o vencida`, `3 pausadas o vencidas`; empty when there are none. */
export function inactiveOffersLabel(inactiveOffers: number): string {
  if (inactiveOffers <= 0) {
    return '';
  }
  return inactiveOffers === 1 ? '1 pausada o vencida' : `${inactiveOffers} pausadas o vencidas`;
}

/**
 * Relative age of the last catalog change, by calendar day: `Actualizada hoy`,
 * `Actualizada ayer`, `Actualizada hace N días`, or the date after a month.
 * Returns an empty string when there is no (valid) timestamp.
 */
export function lastUpdatedLabel(lastUpdatedAt: string | null, today: Date = new Date()): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(lastUpdatedAt ?? '');
  if (!match) {
    return '';
  }
  const [, year, month, day] = match;
  const updated = Date.UTC(Number(year), Number(month) - 1, Number(day));
  const current = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((current - updated) / MS_PER_DAY);

  if (days <= 0) {
    return 'Actualizada hoy';
  }
  if (days === 1) {
    return 'Actualizada ayer';
  }
  if (days < 30) {
    return `Actualizada hace ${days} días`;
  }
  return `Actualizada el ${day}/${month}/${year}`;
}
