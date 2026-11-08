import { describe, expect, it } from 'vitest';

import { AuctionStageInfo, auctionStage } from './auction-stage';

const NOW = Date.parse('2026-11-05T12:00:00Z');
const at = (ms: number): string => new Date(NOW + ms).toISOString();
const HOUR = 3_600_000;

describe('auctionStage', () => {
  // 10 h long, `elapsedHours` already gone.
  const open = (elapsedHours: number): AuctionStageInfo =>
    auctionStage(
      {
        status: 'OPEN',
        startsAt: at(-elapsedHours * HOUR),
        endsAt: at((10 - elapsedHours) * HOUR),
      },
      NOW,
    );

  it('moves from green to the last stretch as the time elapses', () => {
    expect(open(1)).toEqual({ stage: 'green', pct: 10 });
    expect(open(5)).toEqual({ stage: 'yellow', pct: 50 });
    expect(open(8)).toEqual({ stage: 'red', pct: 80 });
    expect(open(9.5)).toEqual({ stage: 'bordo', pct: 95 });
  });

  it('is closed when the end passed, there is no end, or the status is not OPEN', () => {
    expect(auctionStage({ status: 'OPEN', endsAt: at(-1) }, NOW).stage).toBe('closed');
    expect(auctionStage({ status: 'OPEN', endsAt: null }, NOW)).toEqual({
      stage: 'closed',
      pct: 100,
    });
    expect(auctionStage({ status: 'CANCELLED', endsAt: at(HOUR) }, NOW).stage).toBe('closed');
  });

  it('assumes a one-week auction without a start date', () => {
    expect(auctionStage({ status: 'OPEN', endsAt: at(HOUR) }, NOW).stage).toBe('bordo');
    expect(auctionStage({ status: 'OPEN', endsAt: at(6.5 * 24 * HOUR) }, NOW).stage).toBe('green');
  });
});
