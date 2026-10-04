import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { MarketplaceItemType } from './marketplace.models';
import { MarketplaceService } from './marketplace.service';

const CATALOG_URL = '/api/market/courses/c-1/catalog';

describe('MarketplaceService · catalog', () => {
  let service: MarketplaceService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(MarketplaceService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('stays idle without a course id', () => {
    TestBed.runInInjectionContext(() => service.catalog(signal(undefined)));

    TestBed.tick();

    http.expectNone(() => true);
  });

  it('keeps the itemType query param untouched', () => {
    const itemType = signal<MarketplaceItemType | undefined>('SHIELD');
    TestBed.runInInjectionContext(() => service.catalog(signal('c-1'), itemType));

    TestBed.tick();

    const req = http.expectOne(r => r.url.startsWith(CATALOG_URL));
    expect(req.request.urlWithParams).toBe(`${CATALOG_URL}?itemType=SHIELD`);
    req.flush([]);
  });

  it('converts the snake_case wire body into the camelCase offer model', async () => {
    const appRef = TestBed.inject(ApplicationRef);
    const resource = TestBed.runInInjectionContext(() => service.catalog(signal('c-1')));

    TestBed.tick();

    http
      .expectOne(r => r.url.startsWith(CATALOG_URL))
      .flush([
        {
          id: 7,
          course_id: 'c-1',
          template_id: 'tpl-1',
          item_type: 'SHIELD',
          name: 'Shield',
          coin_price: 120,
          limited_stock: false,
          configuration: { charges: 2, applicable_challenges: 'THEORETICAL_ONLY' },
        },
      ]);
    await appRef.whenStable();

    expect(resource.value()?.[0]).toEqual({
      id: 7,
      courseId: 'c-1',
      templateId: 'tpl-1',
      itemType: 'SHIELD',
      name: 'Shield',
      coinPrice: 120,
      limitedStock: false,
      configuration: { charges: 2, applicableChallenges: 'THEORETICAL_ONLY' },
    });
  });
});
