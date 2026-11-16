/**
 * Market B8 capacity pools of a cohort, as the credit screens show them (read-only).
 *
 * This is the front's own view model, not a wire contract. llm-service has no teacher read of the
 * pools yet: the provisioning answer (`MarketPool` of `POST …/market/pools`, credit-economy 0.8.0)
 * carries only `capacity_pool_id`, `offer_id`, `state`, `package_credits` and an estimate of
 * `packages_available`, without the credit states below. Once the read is confirmed, an adapter
 * maps it to these rows; until then the screens receive no rows and say the detail is pending.
 */

/** Lifecycle of a pool in llm-service (`OPEN`, `CLOSING`, `CLOSED`); open to future values. */
export type CreditMarketPoolState = string;

/** One pool of a Market offer: exact CREDITS_V1 decimals, each a distinct economic state. */
export interface CreditMarketPoolRow {
  /** `capacity_pool_id`: identifies the pool, never shown as such. */
  readonly poolId: string;
  /** Market offer id in canonical decimal; the commercial name is Market's, not known here. */
  readonly offerId: string;
  readonly state: CreditMarketPoolState;
  /** Credits of one package of the offer. */
  readonly packageCredits: string;
  /** Capacity still open to new sales. */
  readonly available: string;
  /** Held for purchases in progress: not sold yet, not available either. */
  readonly reserved: string;
  /** Frozen or under review: neither sellable nor delivered. */
  readonly restricted: string;
  /** Already delivered to students by completed purchases. */
  readonly delivered: string;
}

/**
 * What the screen has for the per-pool detail.
 *
 * - `pending`: llm-service exposes no teacher read of the pools (not integrated, not deployed or
 *   V2 off): the cohort totals still show, the detail is said to be pending.
 * - `ready`: the pools of this cohort, possibly none.
 */
export type CreditMarketPoolDetail =
  | { readonly kind: 'pending' }
  | { readonly kind: 'ready'; readonly pools: readonly CreditMarketPoolRow[] };

const KNOWN_POOL_STATES: readonly string[] = ['OPEN', 'CLOSING', 'CLOSED'];

/** Translation key of a pool state; an unknown one gets a safe generic label. */
export function creditMarketPoolStateKey(state: CreditMarketPoolState): string {
  return `aiCredits.economy.marketPools.state.${KNOWN_POOL_STATES.includes(state) ? state : 'unknown'}`;
}

/**
 * The identifiable reference of the offer of a pool while its commercial name is not integrated:
 * the Market offer id as llm-service sent it, never an invented name.
 *
 * @param offerId offer id in canonical decimal.
 * @returns the id itself, trimmed; an empty one reads as unknown upstream.
 */
export function marketOfferReference(offerId: string): string {
  return offerId.trim();
}
