import { BoostMode, ItemType } from './catalog-manage.models';
import { OfferPublicationState, publicationState } from './offer-publication';

/**
 * Why a prize already saved in a chest must be replaced: its copy is a boost by duration (TTL).
 * Which course offers can be picked anew is decided by tpi-market (`purpose=CHEST_PRIZE`,
 * tpi-market#353), so the browser keeps no copy of that rule.
 */
export type ChestPrizeBlock = 'TTL_BOOST';

/** What the prize picker reads from a course offer of the manage listing. */
export interface ChestPrizeOfferSource {
  readonly id: number;
  readonly itemType: ItemType;
  readonly name: string;
  readonly coinPrice: number;
  /** `null` or absent means unlimited stock. */
  readonly availableStock?: number | null;
  readonly active: boolean;
  readonly publicationExpiresAt?: string | null;
  readonly publicationExpiredAt?: string | null;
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
}

/** Dictionary key of the reason shown next to a saved prize that must be replaced. */
export const CHEST_PRIZE_BLOCK_KEYS: Record<ChestPrizeBlock, string> = {
  TTL_BOOST: 'marketplace.chests.prizeOffers.blocked.TTL_BOOST',
};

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
 * One course offer of the prize picker, as the server sent it with `purpose=CHEST_PRIZE`: every
 * offer it answers can be a prize, in its order (active offers first).
 * @param offer the offer of the manage listing
 * @param now when the publication state is judged
 * @returns the option
 */
export function toChestOfferOption(
  offer: ChestPrizeOfferSource,
  now: Date = new Date(),
): ChestOfferOption {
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
  };
}
