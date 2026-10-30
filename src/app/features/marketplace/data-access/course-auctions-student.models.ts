import { AuctionLot, AuctionMode, AuctionStatus } from './auction-manage.models';

/**
 * States of a student's auction bid (DEC-038).
 */
export type AuctionBidStatus =
  'HOLD_REQUESTED' | 'ACTIVE' | 'OUTBID' | 'WITHDRAWN' | 'WINNING' | 'RELEASED' | 'REJECTED';

/**
 * Status of an idempotent auction bid attempt.
 */
export type AuctionBidAttemptStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED';

/**
 * Response of one student's own bid query (`GET .../bids/mine`).
 */
export interface AuctionOwnBidResponse {
  readonly bidId: number;
  readonly auctionId: string;
  readonly status: AuctionBidStatus;
  readonly amount: number;
  readonly holdId?: string | null;
  readonly holdExpiresAt?: string | null;
  readonly createdAt: string;
  readonly withdrawnAt?: string | null;
}

/**
 * Student's view of an open auction item from `GET /api/market/courses/{courseId}/auctions`.
 */
export interface StudentAuctionItem {
  readonly id: string;
  readonly courseId?: string;
  readonly createdBy?: string;
  readonly status: AuctionStatus;
  readonly mode: AuctionMode;
  readonly lot?: AuctionLot | null;
  readonly startsAt?: string | null;
  readonly endsAt?: string | null;
  readonly finalPhaseMinutes?: number | null;
  readonly minIncrement?: number | null;
  readonly baseAmount?: number | null;
  /** Best confirmed bid. `null` with no bids; `undefined` when the phase/mode hides it. */
  readonly bestBid?: number | null;
  /** True when a visible auction is inside its final blind phase; null for blind. */
  readonly inFinalPhase?: boolean | null;
  readonly durationMinutes?: number | null;
}

/**
 * Body of `POST /api/market/courses/{courseId}/auctions/{auctionId}/bids`.
 */
export interface AuctionBidRequest {
  readonly amount: number;
  readonly idempotencyKey: string;
}

/**
 * 202 Accepted response of an auction bid attempt.
 */
export interface AuctionBidResponse {
  readonly attemptId: number;
  readonly auctionId: string;
  readonly status: AuctionBidAttemptStatus;
  readonly requestedTotalAmount: number;
  readonly sealedPhase: boolean;
  readonly createdAt: string;
}

/**
 * 200 response of a voluntary bid withdrawal in a blind auction.
 */
export interface AuctionBidWithdrawalResponse {
  readonly bidId: number;
  readonly auctionId: string;
  readonly status: AuctionBidStatus;
  readonly amount: number;
  readonly refundPending: boolean;
  readonly withdrawnAt: string;
}

/**
 * UI State of the student's own bid relative to the auction.
 */
export type StudentBidState = 'NONE' | 'LEADING' | 'OUTBID' | 'SENT';
