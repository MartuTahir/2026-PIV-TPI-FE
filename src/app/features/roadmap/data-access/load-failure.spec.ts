import { describe, expect, it } from 'vitest';

import { isSessionFailure } from './load-failure';

describe('isSessionFailure', () => {
  it('is true for a missing or forbidden session and false for anything else', () => {
    expect(isSessionFailure({ status: 401 })).toBe(true);
    expect(isSessionFailure({ status: 403 })).toBe(true);
    expect(isSessionFailure({ status: 500 })).toBe(false);
    expect(isSessionFailure({ status: 0 })).toBe(false);
    expect(isSessionFailure(new Error('down'))).toBe(false);
    expect(isSessionFailure(null)).toBe(false);
  });
});
