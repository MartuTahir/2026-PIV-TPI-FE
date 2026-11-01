import type { HelpSources } from '../../core/ui/help-hint/help-hint.models';
import type { MARKETPLACE_HELP_TOPICS } from './help-topics';

const MODEL = 'docs/marketplace-us-5236.md';
const OWNER = 'defined by market team, 2026-10-30';

export const MARKETPLACE_HELP_SOURCES: Readonly<
  Record<keyof typeof MARKETPLACE_HELP_TOPICS, HelpSources>
> = {
  reservedCoins: [
    '2026-PIV-TPI-FE:src/app/features/marketplace/ui/course-market-header/course-market-header.component.ts',
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.header.wallet.tooltip)',
    OWNER,
  ],
  shields: [
    `${MODEL} (scope and recovery)`,
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (accounting.help.lives.step3)',
    OWNER,
  ],
  auctions: [
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.studentAuctions.subtitle)',
    OWNER,
  ],
  communityGoals: [
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.dashboard.communityDescription)',
    OWNER,
  ],
  chests: [
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.dashboard.chestsDescription)',
    OWNER,
  ],
  manageOffers: [
    '2026-PIV-TPI-FE:src/app/features/marketplace/pages/publish-offer-page/publish-offer-page.component.ts',
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.manage.form.priceLabel)',
    OWNER,
  ],
  manageChests: [
    '2026-PIV-TPI-FE:src/app/features/marketplace/pages/chest-publish-manage-page/chest-publish-manage-page.component.ts',
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.chests.manage.createSubtitle)',
    OWNER,
  ],
  manageAuctions: [
    '2026-PIV-TPI-FE:src/app/features/marketplace/pages/auction-form-page/auction-form-page.component.ts',
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.auctions.manage.form.startingPriceLabel)',
    OWNER,
  ],
  manageGoals: [
    '2026-PIV-TPI-FE:src/app/features/marketplace/pages/publish-goal-page/publish-goal-page.component.ts',
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.goals.manage.createSubtitle)',
    OWNER,
  ],
  salesAnalysis: [
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.professor.analysis.subtitle)',
    OWNER,
  ],
  salesCatalog: [
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.professor.analysis.catalogHint)',
    OWNER,
  ],
  salesHistory: ['2026-PIV-TPI-FE:src/assets/i18n/es.json (salesSummary.history.hint)', OWNER],
  offerPick: ['2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.help.offerPick.step1)', OWNER],
  offerGeneral: [
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.help.offerGeneral.step1)',
    OWNER,
  ],
  offerPricing: [
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.help.offerPricing.step1)',
    OWNER,
  ],
  offerDuration: [
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.help.offerDuration.step1)',
    OWNER,
  ],
  auctionType: [
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.help.auctionType.step1)',
    OWNER,
  ],
  auctionInfo: [
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.help.auctionInfo.step1)',
    OWNER,
  ],
  auctionRules: [
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.help.auctionRules.step1)',
    OWNER,
  ],
  auctionLaunch: [
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.help.auctionLaunch.step1)',
    OWNER,
  ],
  chestPrizes: [
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.help.chestPrizes.step1)',
    OWNER,
  ],
  chestWeights: [
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.help.chestWeights.step1)',
    OWNER,
  ],
  chestLimits: [
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.help.chestLimits.step1)',
    OWNER,
  ],
  goalInfo: ['2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.help.goalInfo.step1)', OWNER],
  goalBenefit: [
    '2026-PIV-TPI-FE:src/assets/i18n/es.json (marketplace.help.goalBenefit.step1)',
    OWNER,
  ],
};
