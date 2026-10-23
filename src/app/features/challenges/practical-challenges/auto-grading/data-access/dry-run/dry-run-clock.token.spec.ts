import '@angular/compiler';
import { describe, expect, it } from 'vitest';
import { DEFAULT_DRY_RUN_CLOCK, DRY_RUN_CLOCK } from './dry-run-clock.token';

describe('DRY_RUN_CLOCK', () => {
  it('hasAFactoryThatReturnsTheDefaultClock', () => {
    // When instantiated from the token's factory or directly
    const factory = (DRY_RUN_CLOCK as unknown as { ɵprov: { factory: () => unknown } }).ɵprov
      .factory;
    expect(factory()).toBe(DEFAULT_DRY_RUN_CLOCK);
  });

  it('defaultClockNowReturnsCurrentTimestamp', () => {
    const before = Date.now();
    const now = DEFAULT_DRY_RUN_CLOCK.now();
    const after = Date.now();

    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(after);
  });

  it('defaultClockTimerReturnsAnObservable', () => {
    const obs = DEFAULT_DRY_RUN_CLOCK.timer(100);
    expect(obs).toBeDefined();
    expect(typeof obs.subscribe).toBe('function');
  });

  it('defaultClockPeriodicTimerReturnsAnObservable', () => {
    const obs = DEFAULT_DRY_RUN_CLOCK.timer(100, 1000);
    expect(obs).toBeDefined();
    expect(typeof obs.subscribe).toBe('function');
  });
});
