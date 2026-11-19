import { describe, expect, it } from 'vitest';
import {
  AUCTION_DETAIL_POLL_MS,
  AUCTION_SETTLING_POLL_MS,
  auctionDetailPollInterval,
  auctionIsSettled,
  auctionIsSettling,
} from './auction-live-refresh';
import { AuctionStatus } from './auction-manage.models';

describe('auction-live-refresh', () => {
  describe('auctionIsSettled', () => {
    it.each<AuctionStatus>(['CANCELLED', 'MARKED_DESERTED', 'CLOSED', 'FAILED_SETTLEMENT'])(
      'is true for terminal status %s',
      status => {
        expect(auctionIsSettled(status)).toBe(true);
      },
    );

    it.each<AuctionStatus>([
      'DRAFT',
      'SCHEDULED',
      'OPEN',
      'EVALUATING_WINNER',
      'CREDITING_ITEM',
      'CONFIRMING_LEDGER',
      'RELEASING_LOSERS',
    ])('is false for non-terminal status %s', status => {
      expect(auctionIsSettled(status)).toBe(false);
    });

    it('is false for nullish values', () => {
      expect(auctionIsSettled(null)).toBe(false);
      expect(auctionIsSettled(undefined)).toBe(false);
    });
  });

  describe('auctionIsSettling', () => {
    it.each<string>([
      'CLOSING',
      'EVALUATING_WINNER',
      'CREDITING_ITEM',
      'CONFIRMING_LEDGER',
      'RELEASING_LOSERS',
    ])('is true for settling/closing status %s', status => {
      expect(auctionIsSettling(status)).toBe(true);
    });

    it.each<AuctionStatus>([
      'DRAFT',
      'SCHEDULED',
      'OPEN',
      'CLOSED',
      'CANCELLED',
      'MARKED_DESERTED',
      'FAILED_SETTLEMENT',
    ])('is false for non-settling status %s', status => {
      expect(auctionIsSettling(status)).toBe(false);
    });

    it('is false for nullish values', () => {
      expect(auctionIsSettling(null)).toBe(false);
      expect(auctionIsSettling(undefined)).toBe(false);
    });
  });

  describe('auctionDetailPollInterval', () => {
    it.each<string>([
      'CLOSING',
      'EVALUATING_WINNER',
      'CREDITING_ITEM',
      'CONFIRMING_LEDGER',
      'RELEASING_LOSERS',
    ])('uses 1500 ms while in settlement status %s', status => {
      expect(auctionDetailPollInterval(status)).toBe(AUCTION_SETTLING_POLL_MS);
      expect(auctionDetailPollInterval(status)).toBe(1_500);
    });

    it.each<AuctionStatus>([
      'OPEN',
      'SCHEDULED',
      'DRAFT',
      'CLOSED',
      'CANCELLED',
      'MARKED_DESERTED',
      'FAILED_SETTLEMENT',
    ])('keeps 5000 ms for status %s', status => {
      expect(auctionDetailPollInterval(status)).toBe(AUCTION_DETAIL_POLL_MS);
      expect(auctionDetailPollInterval(status)).toBe(5_000);
    });

    it('defaults to 5000 ms for nullish values', () => {
      expect(auctionDetailPollInterval(null)).toBe(AUCTION_DETAIL_POLL_MS);
      expect(auctionDetailPollInterval(undefined)).toBe(AUCTION_DETAIL_POLL_MS);
    });
  });
});
