import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { debounceBurst, EVENT_BURST_MS } from './event-burst';

describe('debounceBurst', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('runs once, after the burst ends', () => {
    const action = vi.fn<() => void>();
    const debounced = debounceBurst(action);

    debounced();
    vi.advanceTimersByTime(EVENT_BURST_MS - 1);
    debounced();
    vi.advanceTimersByTime(EVENT_BURST_MS - 1);
    expect(action).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('runs again for a later burst', () => {
    const action = vi.fn<() => void>();
    const debounced = debounceBurst(action, 100);

    debounced();
    vi.advanceTimersByTime(100);
    debounced();
    vi.advanceTimersByTime(100);

    expect(action).toHaveBeenCalledTimes(2);
  });

  it('drops the pending run when cancelled', () => {
    const action = vi.fn<() => void>();
    const debounced = debounceBurst(action, 100);

    debounced();
    debounced.cancel();
    vi.advanceTimersByTime(1000);

    expect(action).not.toHaveBeenCalled();
  });
});
