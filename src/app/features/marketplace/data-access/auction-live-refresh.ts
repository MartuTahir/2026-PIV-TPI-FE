import { DEFAULT_POLL_MS } from '../../../core/utils/poll-every';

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
