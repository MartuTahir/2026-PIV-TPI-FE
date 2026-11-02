import type { HelpSources } from '../../core/ui/help-hint/help-hint.models';
import type { MARKET_CATALOG_HELP_TOPICS } from './help-topics';

/** Who proposed the texts; Mercado, which owns the concept, still has to approve them. */
const PROPOSED = 'proposed by Aylen Garcia Maestri (Group 12, Accounting), 2026-11-01';

/** Evidence behind each help; only the spec reads this file, so it stays out of the bundle. */
export const MARKET_CATALOG_HELP_SOURCES: Readonly<
  Record<keyof typeof MARKET_CATALOG_HELP_TOPICS, HelpSources>
> = {
  catalog: [
    '2026-PIV-TPI-FE:src/app/features/marketplace/data-access/catalog-manage.service.ts (mapOffer)',
    PROPOSED,
  ],
  catalogSpent: [
    '2026-PIV-TPI-FE:src/app/features/accounting/pages/staff-economy-page/staff-economy.service.ts (storeSalesResource: total_coins_spent of tpi-market sales/summary)',
    PROPOSED,
  ],
};
