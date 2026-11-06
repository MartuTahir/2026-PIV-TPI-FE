import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { isStaleOffer, OFFER_STALE_CODE } from './institutional-offer-api';

describe('isStaleOffer', () => {
  it('recognises the 409 of a template that is no longer the current one', () => {
    const failure = new HttpErrorResponse({ status: 409, error: { code: OFFER_STALE_CODE } });
    expect(isStaleOffer(failure)).toBe(true);
  });

  it('does not take another conflict, another status or a network failure for it', () => {
    expect(isStaleOffer(new HttpErrorResponse({ status: 409, error: { code: 'OTHER' } }))).toBe(
      false,
    );
    expect(
      isStaleOffer(new HttpErrorResponse({ status: 422, error: { code: OFFER_STALE_CODE } })),
    ).toBe(false);
    expect(isStaleOffer(new HttpErrorResponse({ status: 0 }))).toBe(false);
    expect(isStaleOffer(null)).toBe(false);
  });
});
