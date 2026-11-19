import { describe, expect, it } from 'vitest';
import { GOAL_SETTLING_POLL_MS, goalIsSettling, goalIsTerminal } from './goal-live-refresh';

describe('goal-live-refresh', () => {
  it('defines GOAL_SETTLING_POLL_MS as 2000 ms', () => {
    expect(GOAL_SETTLING_POLL_MS).toBe(2_000);
  });

  describe('goalIsSettling', () => {
    it.each<string>(['SETTLING', 'FORFEITING'])(
      'is true for in-progress settlement status %s',
      status => {
        expect(goalIsSettling(status)).toBe(true);
      },
    );

    it.each<string>(['DRAFT', 'OPEN', 'FUNDED', 'COMPLETED', 'FAILED', 'CANCELLED'])(
      'is false for non-settling status %s',
      status => {
        expect(goalIsSettling(status)).toBe(false);
      },
    );

    it('is false for nullish values', () => {
      expect(goalIsSettling(null)).toBe(false);
      expect(goalIsSettling(undefined)).toBe(false);
    });
  });

  describe('goalIsTerminal', () => {
    it.each<string>(['FUNDED', 'COMPLETED', 'FAILED', 'CANCELLED'])(
      'is true for terminal status %s',
      status => {
        expect(goalIsTerminal(status)).toBe(true);
      },
    );

    it.each<string>(['DRAFT', 'OPEN', 'SETTLING', 'FORFEITING'])(
      'is false for non-terminal status %s',
      status => {
        expect(goalIsTerminal(status)).toBe(false);
      },
    );

    it('is false for nullish values', () => {
      expect(goalIsTerminal(null)).toBe(false);
      expect(goalIsTerminal(undefined)).toBe(false);
    });
  });
});
