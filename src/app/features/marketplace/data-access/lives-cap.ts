import { BackendAccountState } from '../../accounting/data-access/accounting-http/backend-accounting.dto';

/** The bits of an offer that decide how many lives it grants. */
interface LifeOffer {
  readonly itemType: string;
  readonly configuration?: { readonly livesGranted?: number | null } | null;
}

/** How a LIFE offer fits the student's lives cap in its course. */
export interface LivesCap {
  /** The student already has the maximum lives, so the offer cannot be bought. */
  readonly maxReached: boolean;
  /** Lives that will actually be credited when the offer grants more than fit, else `null`. */
  readonly partial: number | null;
}

const NO_CAP: LivesCap = { maxReached: false, partial: null };

/** Compares a LIFE offer with the course account; other offers and a missing account are never capped. */
export function livesCapOf(
  offer: LifeOffer | undefined,
  account: Pick<BackendAccountState, 'currentLives' | 'maxLives'> | undefined,
): LivesCap {
  if (offer?.itemType !== 'LIFE' || !account) return NO_CAP;
  const { currentLives, maxLives } = account;
  if (currentLives >= maxLives) return { maxReached: true, partial: null };
  const livesGranted = offer.configuration?.livesGranted ?? 1;
  return {
    maxReached: false,
    partial: currentLives + livesGranted > maxLives ? maxLives - currentLives : null,
  };
}
