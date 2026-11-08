import { describe, expect, it } from 'vitest';

import {
  auctionView,
  bidStep,
  isFinalPhase,
  maxBid,
  minBid,
  myBidState,
} from './auction-bid-rules';
import { StudentAuctionItem } from './course-auctions-student.models';

const NOW = Date.parse('2026-11-05T12:00:00Z');
const MINUTE = 60_000;

const visible: StudentAuctionItem = {
  id: 'a',
  status: 'OPEN',
  mode: 'VISIBLE',
  endsAt: new Date(NOW + 60 * MINUTE).toISOString(),
  bestBid: 1000,
  baseAmount: 500,
  minIncrement: 50,
  finalPhaseMinutes: 15,
};
const blind: StudentAuctionItem = { ...visible, mode: 'BLIND', bestBid: null, minIncrement: null };

describe('auction bid rules', () => {
  it('enters the final phase by the flag or by the minutes left, in visible auctions only', () => {
    expect(isFinalPhase(visible, NOW)).toBe(false);
    expect(isFinalPhase({ ...visible, inFinalPhase: true }, NOW)).toBe(true);
    expect(isFinalPhase(visible, NOW + 50 * MINUTE)).toBe(true);
    expect(isFinalPhase({ ...visible, endsAt: new Date(NOW - MINUTE).toISOString() }, NOW)).toBe(
      false,
    );
    expect(isFinalPhase({ ...blind, inFinalPhase: true }, NOW)).toBe(false);
  });

  it('hides the offers of a blind auction and of the final phase', () => {
    expect(auctionView(visible, NOW)).toBe('VISIBLE');
    expect(auctionView(blind, NOW)).toBe('BLIND');
    expect(auctionView({ ...visible, inFinalPhase: true }, NOW)).toBe('FINAL');
  });

  it('tells the own bid state only where the offers are visible', () => {
    expect(myBidState(visible, undefined, NOW)).toBe('NONE');
    expect(myBidState(visible, 1000, NOW)).toBe('LEADING');
    expect(myBidState(visible, 700, NOW)).toBe('OUTBID');
    expect(myBidState(blind, 700, NOW)).toBe('SENT');
  });

  it('asks the leader plus the increment, or the base offer, and always over the own bid', () => {
    expect(minBid(visible, undefined)).toBe(1050);
    expect(minBid({ ...visible, bestBid: null }, undefined)).toBe(500);
    expect(minBid(blind, undefined)).toBe(500);
    expect(minBid(blind, 800)).toBe(801);
  });

  it('adds the own held bid to what the balance covers, and knows nothing without a balance', () => {
    expect(maxBid(200, 45)).toBe(245);
    expect(maxBid(200, undefined)).toBe(200);
    expect(maxBid(null, 45)).toBeNull();
  });

  it('moves by the increment in a visible auction and by one coin in a blind one', () => {
    expect(bidStep(visible)).toBe(50);
    expect(bidStep(blind)).toBe(1);
  });
});
