import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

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

  it('converts a camelCase request body to snake_case and a snake_case response to camelCase', async () => {
    const promise = firstValueFrom(http.post('/api/resource', { firstName: 'Ana' }));
    const request = controller.expectOne('/api/resource');
    expect(request.request.body).toEqual({ first_name: 'Ana' });
    request.flush({ first_name: 'Ana' });

    const response = (await promise) as { firstName: string };
    expect(response.firstName).toBe('Ana');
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

  it('leaves FormData request bodies untouched', async () => {
    const formData = new FormData();
    formData.append('file', new Blob(['x'], { type: 'text/csv' }), 'padron.csv');

    const promise = firstValueFrom(http.post('/api/upload', formData));
    const request = controller.expectOne('/api/upload');
    expect(request.request.body).toBe(formData);
    request.flush({ status: 'ok' });
    await promise;
  });

  it('leaves Blob request bodies untouched', async () => {
    const blob = new Blob(['raw'], { type: 'application/octet-stream' });

    const promise = firstValueFrom(http.post('/api/binary', blob));
    const request = controller.expectOne('/api/binary');
    expect(request.request.body).toBe(blob);
    request.flush({ status: 'ok' });
    await promise;
  });

  it('passes Blob responses through without key conversion', async () => {
    const source = new Blob(['legajo,nombre\n11999,Patricia'], { type: 'text/csv' });

    const promise = firstValueFrom(http.get('/api/export', { responseType: 'blob' }));
    const request = controller.expectOne('/api/export');
    request.flush(source);
    const response = await promise;

    expect(response).toBe(source);
    expect(await response.text()).toBe('legajo,nombre\n11999,Patricia');
  });
});
