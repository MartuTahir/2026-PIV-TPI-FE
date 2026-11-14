import {
  ApplicableChallenges,
  BoostMode,
  ConsumptionRule,
  ItemType,
} from './catalog-manage.models';
import { OfferPublicationState, publicationState } from './offer-publication';

/**
 * Why tpi-market refuses a course offer as a chest prize (`ChestPrizeResolver`):
 * a boost by duration (TTL), or a configuration its delivery cannot work with.
 * A missing or deleted offer is refused too, but the manage listing cannot tell it apart.
 */
export type ChestPrizeBlock = 'TTL_BOOST' | 'INCOMPLETE';

/** Whether an offer can be a chest prize and, when it cannot, why. */
export type ChestPrizeEligibility =
  { readonly eligible: true } | { readonly eligible: false; readonly reason: ChestPrizeBlock };

/** What the rule reads from a course offer of the manage listing. */
export interface ChestPrizeOfferSource {
  readonly id: number;
  readonly templateId?: string | null;
  readonly itemType: ItemType;
  readonly name: string;
  readonly coinPrice: number;
  /** `null` or absent means unlimited stock. */
  readonly availableStock?: number | null;
  readonly active: boolean;
  readonly publicationExpiresAt?: string | null;
  readonly publicationExpiredAt?: string | null;
  readonly configuration?: {
    readonly charges?: number | null;
    readonly applicableChallenges?: ApplicableChallenges | null;
    readonly usableInExams?: boolean | null;
    readonly multiplier?: number | null;
    readonly boostMode?: BoostMode | null;
    readonly durationMinutes?: number | null;
    readonly attempts?: number | null;
    readonly consumptionRule?: ConsumptionRule | null;
    readonly livesGranted?: number | null;
  } | null;
}

/** A course offer as the prize picker lists it. */
export interface ChestOfferOption {
  readonly id: number;
  readonly name: string;
  readonly coinPrice: number;
  readonly itemType: ItemType;
  /** A paused or expired offer can still be a prize: the chest keeps its own copy. */
  readonly state: OfferPublicationState;
  /** The chest keeps delivering a sold-out offer without taking stock (`OFFER_SOLD_OUT`). */
  readonly soldOut: boolean;
  /** Why it cannot be picked; `null` when it can. */
  readonly blockedReason: ChestPrizeBlock | null;
}

/** Dictionary key of the reason shown next to an offer that cannot be a prize. */
export const CHEST_PRIZE_BLOCK_KEYS: Record<ChestPrizeBlock, string> = {
  TTL_BOOST: 'marketplace.chests.prizeOffers.blocked.TTL_BOOST',
  INCOMPLETE: 'marketplace.chests.prizeOffers.blocked.INCOMPLETE',
};

const PRIZE_ITEM_TYPES: readonly ItemType[] = ['SHIELD', 'BOOST_XP', 'BOOST_COINS', 'LIFE'];

function positive(value: number | null | undefined): boolean {
  return value != null && value > 0;
}

/** Mirrors `AuctionItemSnapshot.hasDeliveryConfiguration` of tpi-market. */
function hasDeliveryConfiguration(offer: ChestPrizeOfferSource): boolean {
  const config = offer.configuration ?? {};
  switch (offer.itemType) {
    case 'SHIELD':
      return positive(config.charges) && config.applicableChallenges != null;
    case 'BOOST_XP':
    case 'BOOST_COINS':
      // The scope and exam flag travel with the copy but are not required: tpi-market falls
      // back to all challenges, usable in exams.
      if (config.multiplier == null || config.boostMode == null) return false;
      return config.boostMode === 'TTL'
        ? positive(config.durationMinutes)
        : positive(config.attempts) && config.consumptionRule != null;
    case 'LIFE':
      return positive(config.livesGranted);
    default:
      return false;
  }
}

/**
 * Pure rule of which course offers tpi-market accepts as a chest prize.
 *
 * - A boost by duration (TTL) is refused always. tpi-market only accepts it while
 *   `market.offers.ttl-boost.enabled` is on, the flag is not exposed to the frontend,
 *   and US-14145 leaves boosts by duration out of the prizes.
 * - An offer missing a value its delivery needs is refused, as the snapshot check does.
 * - Paused, expired and sold-out offers are accepted: the chest stores a copy of the offer.
 */
export function chestPrizeEligibility(offer: ChestPrizeOfferSource): ChestPrizeEligibility {
  const identity = !!offer.templateId?.trim() && !!offer.name?.trim();
  if (!identity || !hasDeliveryConfiguration(offer)) {
    return { eligible: false, reason: 'INCOMPLETE' };
  }
  if (isTtlBoost(offer.itemType, offer.configuration?.boostMode)) {
    return { eligible: false, reason: 'TTL_BOOST' };
  }
  return { eligible: true };
}

function isTtlBoost(itemType: ItemType, boostMode: BoostMode | null | undefined): boolean {
  return (itemType === 'BOOST_XP' || itemType === 'BOOST_COINS') && boostMode === 'TTL';
}

/**
 * Why a prize already saved in a draft must be replaced, judged by its saved copy and not by
 * the offer it came from. tpi-market keeps the copy of every unchanged prize when a draft is
 * saved again (`ChestPrizeMerger`), so an offer paused, deleted or edited after the copy does
 * not matter. Only a copy of a boost by duration does: US-14145 leaves them out of the prizes,
 * and the chest cannot be bought while `market.offers.ttl-boost.enabled` is off.
 *
 * @returns the reason, or `null` when the saved prize can stay
 */
export function savedChestPrizeBlock(prize: {
  readonly itemType?: ItemType | null;
  readonly boostMode?: BoostMode | null;
}): ChestPrizeBlock | null {
  // A coins prize has no item type: it is never a boost, so nothing blocks it.
  return prize.itemType != null && isTtlBoost(prize.itemType, prize.boostMode) ? 'TTL_BOOST' : null;
}

/**
 * The course offers of the prize picker, in the order it lists them: active offers
 * first, then paused or expired ones, then the ones that cannot be picked. Each group
 * keeps the catalog order. Item types a chest cannot hold are left out.
 */
export function toChestOfferOptions(
  offers: readonly ChestPrizeOfferSource[],
  now: Date = new Date(),
): ChestOfferOption[] {
  const options = offers
    .filter(offer => PRIZE_ITEM_TYPES.includes(offer.itemType))
    .map((offer): ChestOfferOption => {
      const eligibility = chestPrizeEligibility(offer);
      return {
        id: offer.id,
        name: offer.name,
        coinPrice: offer.coinPrice,
        itemType: offer.itemType,
        state: publicationState(
          {
            active: offer.active,
            publicationExpiresAt: offer.publicationExpiresAt ?? undefined,
            publicationExpiredAt: offer.publicationExpiredAt ?? undefined,
          },
          now,
        ),
        soldOut: offer.availableStock != null && offer.availableStock <= 0,
        blockedReason: eligibility.eligible ? null : eligibility.reason,
      };
    });
  const rank = (option: ChestOfferOption): number =>
    option.blockedReason ? 2 : option.state === 'ACTIVE' ? 0 : 1;
  // Array.prototype.sort is stable, so each group keeps the catalog order.
  return options.sort((a, b) => rank(a) - rank(b));
}
