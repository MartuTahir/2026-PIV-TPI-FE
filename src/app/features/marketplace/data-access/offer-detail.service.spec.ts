import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { HttpGenericService } from '../../../core/http/http-generic.service';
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

  it('builds the reactive query for the tpi-market offer detail endpoint', () => {
    service.detail(() => '42');

    expect(httpService.request).toBe('/market/offers/42');
  });

  it('requests the plain URL, leaving the case conversion to the global interceptor', () => {
    service.detail(() => '42');

    expect(typeof httpService.request).toBe('string');
  });

  it('encodes the offer id before adding it to the URL', () => {
    service.detail(() => 'a/b c');

    expect(httpService.request).toBe('/market/offers/a%2Fb%20c');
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
