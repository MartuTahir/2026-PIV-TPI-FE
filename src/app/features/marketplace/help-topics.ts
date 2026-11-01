import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/**
 * Help topics for concepts explained in the marketplace screens (dashboard, header, resources, sections, and management).
 * The texts live in the `marketplace.help.*` dictionaries.
 * The evidence behind each text is documented in `help-sources.ts`.
 */
export const MARKETPLACE_HELP_TOPICS: Readonly<
  Record<
    | 'reservedCoins'
    | 'shields'
    | 'auctions'
    | 'communityGoals'
    | 'chests'
    | 'manageOffers'
    | 'manageChests'
    | 'manageAuctions'
    | 'manageGoals'
    | 'salesAnalysis'
    | 'salesCatalog'
    | 'salesHistory'
    | 'offerPick'
    | 'offerGeneral'
    | 'offerPricing'
    | 'offerDuration'
    | 'auctionType'
    | 'auctionInfo'
    | 'auctionRules'
    | 'auctionLaunch'
    | 'chestPrizes'
    | 'chestWeights'
    | 'chestLimits'
    | 'goalInfo'
    | 'goalBenefit',
    HelpTopic
  >
> = {
  reservedCoins: {
    id: 'reservedCoins',
    titleKey: 'marketplace.help.reservedCoins.title',
    stepKeys: [
      'marketplace.help.reservedCoins.step1',
      'marketplace.help.reservedCoins.step2',
      'marketplace.help.reservedCoins.step3',
    ],
  },
  shields: {
    id: 'shields',
    titleKey: 'marketplace.help.shields.title',
    stepKeys: [
      'marketplace.help.shields.step1',
      'marketplace.help.shields.step2',
      'marketplace.help.shields.step3',
    ],
  },
  auctions: {
    id: 'auctions',
    titleKey: 'marketplace.help.auctions.title',
    stepKeys: [
      'marketplace.help.auctions.step1',
      'marketplace.help.auctions.step2',
      'marketplace.help.auctions.step3',
    ],
  },
  communityGoals: {
    id: 'communityGoals',
    titleKey: 'marketplace.help.communityGoals.title',
    stepKeys: [
      'marketplace.help.communityGoals.step1',
      'marketplace.help.communityGoals.step2',
      'marketplace.help.communityGoals.step3',
    ],
  },
  chests: {
    id: 'chests',
    titleKey: 'marketplace.help.chests.title',
    stepKeys: [
      'marketplace.help.chests.step1',
      'marketplace.help.chests.step2',
      'marketplace.help.chests.step3',
    ],
  },
  manageOffers: {
    id: 'manageOffers',
    titleKey: 'marketplace.help.manageOffers.title',
    stepKeys: [
      'marketplace.help.manageOffers.step1',
      'marketplace.help.manageOffers.step2',
      'marketplace.help.manageOffers.step3',
    ],
  },
  manageChests: {
    id: 'manageChests',
    titleKey: 'marketplace.help.manageChests.title',
    stepKeys: [
      'marketplace.help.manageChests.step1',
      'marketplace.help.manageChests.step2',
      'marketplace.help.manageChests.step3',
    ],
  },
  manageAuctions: {
    id: 'manageAuctions',
    titleKey: 'marketplace.help.manageAuctions.title',
    stepKeys: [
      'marketplace.help.manageAuctions.step1',
      'marketplace.help.manageAuctions.step2',
      'marketplace.help.manageAuctions.step3',
    ],
  },
  manageGoals: {
    id: 'manageGoals',
    titleKey: 'marketplace.help.manageGoals.title',
    stepKeys: [
      'marketplace.help.manageGoals.step1',
      'marketplace.help.manageGoals.step2',
      'marketplace.help.manageGoals.step3',
    ],
  },
  salesAnalysis: {
    id: 'salesAnalysis',
    titleKey: 'marketplace.help.salesAnalysis.title',
    stepKeys: ['marketplace.help.salesAnalysis.step1'],
  },
  salesCatalog: {
    id: 'salesCatalog',
    titleKey: 'marketplace.help.salesCatalog.title',
    stepKeys: ['marketplace.help.salesCatalog.step1'],
  },
  salesHistory: {
    id: 'salesHistory',
    titleKey: 'marketplace.help.salesHistory.title',
    stepKeys: ['marketplace.help.salesHistory.step1'],
  },
  offerPick: {
    id: 'offerPick',
    titleKey: 'marketplace.help.offerPick.title',
    stepKeys: ['marketplace.help.offerPick.step1'],
  },
  offerGeneral: {
    id: 'offerGeneral',
    titleKey: 'marketplace.help.offerGeneral.title',
    stepKeys: ['marketplace.help.offerGeneral.step1'],
  },
  offerPricing: {
    id: 'offerPricing',
    titleKey: 'marketplace.help.offerPricing.title',
    stepKeys: ['marketplace.help.offerPricing.step1'],
  },
  offerDuration: {
    id: 'offerDuration',
    titleKey: 'marketplace.help.offerDuration.title',
    stepKeys: ['marketplace.help.offerDuration.step1'],
  },
  auctionType: {
    id: 'auctionType',
    titleKey: 'marketplace.help.auctionType.title',
    stepKeys: ['marketplace.help.auctionType.step1'],
  },
  auctionInfo: {
    id: 'auctionInfo',
    titleKey: 'marketplace.help.auctionInfo.title',
    stepKeys: ['marketplace.help.auctionInfo.step1'],
  },
  auctionRules: {
    id: 'auctionRules',
    titleKey: 'marketplace.help.auctionRules.title',
    stepKeys: ['marketplace.help.auctionRules.step1'],
  },
  auctionLaunch: {
    id: 'auctionLaunch',
    titleKey: 'marketplace.help.auctionLaunch.title',
    stepKeys: ['marketplace.help.auctionLaunch.step1'],
  },
  chestPrizes: {
    id: 'chestPrizes',
    titleKey: 'marketplace.help.chestPrizes.title',
    stepKeys: ['marketplace.help.chestPrizes.step1'],
  },
  chestWeights: {
    id: 'chestWeights',
    titleKey: 'marketplace.help.chestWeights.title',
    stepKeys: ['marketplace.help.chestWeights.step1'],
  },
  chestLimits: {
    id: 'chestLimits',
    titleKey: 'marketplace.help.chestLimits.title',
    stepKeys: ['marketplace.help.chestLimits.step1'],
  },
  goalInfo: {
    id: 'goalInfo',
    titleKey: 'marketplace.help.goalInfo.title',
    stepKeys: ['marketplace.help.goalInfo.step1'],
  },
  goalBenefit: {
    id: 'goalBenefit',
    titleKey: 'marketplace.help.goalBenefit.title',
    stepKeys: ['marketplace.help.goalBenefit.step1'],
  },
};
