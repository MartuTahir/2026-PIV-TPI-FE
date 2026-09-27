import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { caseConverterInterceptor, SKIP_CASE_CONVERSION } from './case-converter.interceptor';

describe('caseConverterInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('converts a camelCase request body to snake_case by default', () => {
    http.post('/api/v1/marketplace/offers', { coinPrice: 100 }).subscribe();

    const req = controller.expectOne('/api/v1/marketplace/offers');
    expect(req.request.body).toEqual({ coin_price: 100 });
    req.flush({});
  });

  it('bypasses the conversion for a request that sets SKIP_CASE_CONVERSION', () => {
    const context = new HttpContext().set(SKIP_CASE_CONVERSION, true);
    http
      .post('/api/market/courses/c-1/catalog/manage', { coinPrice: 100 }, { context })
      .subscribe();

    const req = controller.expectOne('/api/market/courses/c-1/catalog/manage');
    expect(req.request.body).toEqual({ coinPrice: 100 });
    req.flush({ coinPrice: 100 });
  });

  it('leaves a camelCase response body untouched when the request bypasses conversion', () => {
    const context = new HttpContext().set(SKIP_CASE_CONVERSION, true);
    let body: unknown;
    http.get('/api/market/templates', { context }).subscribe(b => (body = b));

    controller.expectOne('/api/market/templates').flush({ coinPrice: 400 });
    expect(body).toEqual({ coinPrice: 400 });
  });

  it('still converts a response body to camelCase for a non-bypassed request', () => {
    let body: unknown;
    http.get('/api/v1/marketplace/offers/1').subscribe(b => (body = b));

    controller.expectOne('/api/v1/marketplace/offers/1').flush({ coin_price: 400 });
    expect(body).toEqual({ coinPrice: 400 });
  });
});
