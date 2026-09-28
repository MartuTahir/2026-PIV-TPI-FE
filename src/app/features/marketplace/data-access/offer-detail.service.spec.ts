import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import { StorefrontOffer } from './offer-detail.models';
import { OfferDetailService } from './offer-detail.service';

class HttpGenericServiceStub {
  readonly created = {} as HttpResourceRef<StorefrontOffer | undefined>;
  request: string | HttpResourceRequest | undefined;

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.request = urlOrRequestFn();
    return this.created as unknown as HttpResourceRef<T | undefined>;
  }
}

describe('OfferDetailService', () => {
  let service: OfferDetailService;
  let httpService: HttpGenericServiceStub;

  beforeEach(() => {
    httpService = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpService }],
    });
    service = TestBed.inject(OfferDetailService);
  });

  /** The request the service built, which must be the object form (url + context). */
  function builtRequest(): HttpResourceRequest {
    expect(typeof httpService.request).toBe('object');
    return httpService.request as HttpResourceRequest;
  }

  it('builds the reactive query for the tpi-market offer detail endpoint', () => {
    service.detail(() => '42');

    expect(builtRequest().url).toBe('/market/offers/42');
  });

  it('skips the case-converter interceptor, as tpi-market is already camelCase', () => {
    service.detail(() => '42');

    expect(builtRequest().context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('encodes the offer id before adding it to the URL', () => {
    service.detail(() => 'a/b c');

    expect(builtRequest().url).toBe('/market/offers/a%2Fb%20c');
  });

  it('does not request anything while there is no offer id', () => {
    service.detail(() => undefined);

    expect(httpService.request).toBeUndefined();
  });

  it('returns the resource created by the generic HTTP service', () => {
    const resource: HttpResourceRef<StorefrontOffer | undefined> = service.detail(() => '42');

    expect(resource).toBe(httpService.created);
  });
});
