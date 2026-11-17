import { DEFAULT_POLL_MS } from '../../../core/utils/poll-every';
import { AuctionStatus } from './auction-manage.models';

/**
 * How often an auction detail (student or staff) reads the auction, its ranking and its bids
 * again, so a bid of someone else or a close by the professor shows up without reloading the page.
 */
export const AUCTION_DETAIL_POLL_MS = DEFAULT_POLL_MS;

/**
 * How often an auction list reads the course auctions again. Slower than a detail: the staff list
 * reads its status and mode totals on every tick too, and a list only needs to notice auctions that
 * open, close or change their best bid.
 */
export const AUCTION_LIST_POLL_MS = 15_000;

/**
 * States an auction never leaves on its own: cancelled, deserted, closed and settled, or parked in
 * a failed settlement for an administrator. A detail in one of them stops reading it again. The
 * settlement steps (`EVALUATING_WINNER` to `RELEASING_LOSERS`) still move, so they keep polling.
 */
const SETTLED_AUCTION_STATUSES: ReadonlySet<AuctionStatus> = new Set<AuctionStatus>([
  'CANCELLED',
  'MARKED_DESERTED',
  'CLOSED',
  'FAILED_SETTLEMENT',
]);

/** Whether the auction is in a state that no longer changes by itself. */
export function auctionIsSettled(status: AuctionStatus | null | undefined): boolean {
  return !!status && SETTLED_AUCTION_STATUSES.has(status);
}
