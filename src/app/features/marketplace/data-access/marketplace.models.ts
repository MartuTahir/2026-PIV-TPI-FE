export type MarketplaceItemType = 'SHIELD' | 'BOOST_XP' | 'BOOST_COINS' | 'LIFE';

export type MarketplaceBoostMode = 'TTL' | 'PER_EXAM';

export type MarketplaceConsumptionRule = 'ALWAYS_CONSUME' | 'CONSUME_ON_PASS_ONLY';

export type MarketplaceChallengeApplicability =
  'ALL' | 'THEORETICAL_ONLY' | 'PRACTICAL_ONLY' | 'NO_EXAMS';

/** Mechanical effect returned by Mercado for a student-facing offer. */
export interface MarketplaceOfferConfiguration {
  readonly charges?: number | null;
  readonly applicableChallenges?: MarketplaceChallengeApplicability | null;
  readonly multiplier?: number | null;
  readonly boostMode?: MarketplaceBoostMode | null;
  readonly durationMinutes?: number | null;
  readonly attempts?: number | null;
  readonly consumptionRule?: MarketplaceConsumptionRule | null;
  readonly livesGranted?: number | null;
  readonly effectSummary?: string | null;
}

/** Public storefront contract exposed to enrolled students. */
export interface MarketplaceOffer {
  readonly id: number;
  readonly courseId: string;
  readonly templateId: string;
  readonly itemType: MarketplaceItemType;
  readonly name: string;
  readonly description?: string | null;
  readonly coinPrice: number;
  readonly totalStock?: number | null;
  readonly availableStock?: number | null;
  readonly limitedStock: boolean;
  readonly active?: boolean | null;
  readonly status?: string | null;
  readonly icon?: string | null;
  readonly badgeLabel?: string | null;
  readonly configuration?: MarketplaceOfferConfiguration | null;
  readonly publicationExpiresAt?: string | null;
  readonly updatedAt?: string | null;
}

export const MARKETPLACE_ITEM_TYPES: readonly MarketplaceItemType[] = [
  'SHIELD',
  'BOOST_XP',
  'BOOST_COINS',
  'LIFE',
];

export function isMarketplaceOfferAvailable(offer: MarketplaceOffer): boolean {
  const hasStock = !offer.limitedStock || (offer.availableStock ?? 0) > 0;
  return offer.active !== false && offer.status !== 'INACTIVE' && hasStock;
}
