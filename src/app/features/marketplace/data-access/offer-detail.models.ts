/** Item types offered by the Market base templates. */
export type OfferItemType = 'SHIELD' | 'BOOST_XP' | 'BOOST_COINS' | 'LIFE';

/** Which challenges a SHIELD protects. */
export type ChallengeApplicability = 'ALL' | 'THEORETICAL_ONLY' | 'PRACTICAL_ONLY' | 'NO_EXAMS';

/** Whether a boost lasts for some minutes or for some exam attempts. */
export type BoostMode = 'TTL' | 'PER_EXAM';

/** When a boost charge is spent. */
export type ConsumptionRule = 'ALWAYS_CONSUME' | 'CONSUME_ON_PASS_ONLY';

/** Effect parameters of an offer. Only the ones of its item type are filled. */
export interface StorefrontOfferConfiguration {
  readonly charges?: number | null;
  readonly applicableChallenges?: ChallengeApplicability | null;
  readonly multiplier?: number | null;
  readonly boostMode?: BoostMode | null;
  readonly durationMinutes?: number | null;
  readonly attempts?: number | null;
  readonly consumptionRule?: ConsumptionRule | null;
  readonly livesGranted?: number | null;
  readonly effectSummary?: string | null;
}

/**
 * Offer as shown to a student (`StorefrontOfferDto` in tpi-market).
 * `totalStock` / `availableStock` are null when the stock is unlimited.
 */
export interface StorefrontOffer {
  readonly id: number;
  readonly courseId: string;
  readonly templateId: string;
  readonly itemType: OfferItemType;
  readonly name: string;
  readonly description?: string | null;
  readonly coinPrice: number;
  readonly totalStock: number | null;
  readonly availableStock: number | null;
  readonly limitedStock: boolean;
  readonly active: boolean;
  readonly configuration: StorefrontOfferConfiguration;
  readonly updatedAt?: string;
}
