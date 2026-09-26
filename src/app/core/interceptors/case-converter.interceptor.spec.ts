import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { caseConverterInterceptor } from './case-converter.interceptor';

describe('caseConverterInterceptor', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('converts JSON request bodies from camelCase to snake_case', async () => {
    const promise = firstValueFrom(http.post('/api/resource', { firstName: 'Ana' }));
    const request = httpTesting.expectOne('/api/resource');
    expect(request.request.body).toEqual({ first_name: 'Ana' });
    request.flush({ first_name: 'Ana' });
    const response = (await promise) as { firstName: string };
    expect(response.firstName).toBe('Ana');
  });

  it('leaves FormData request bodies untouched', async () => {
    const formData = new FormData();
    formData.append('file', new Blob(['x'], { type: 'text/csv' }), 'padron.csv');

    const promise = firstValueFrom(http.post('/api/upload', formData));
    const request = httpTesting.expectOne('/api/upload');
    expect(request.request.body).toBe(formData);
    request.flush({ status: 'ok' });
    await promise;
  });

  it('leaves Blob request bodies untouched', async () => {
    const blob = new Blob(['raw'], { type: 'application/octet-stream' });

    const promise = firstValueFrom(http.post('/api/binary', blob));
    const request = httpTesting.expectOne('/api/binary');
    expect(request.request.body).toBe(blob);
    request.flush({ status: 'ok' });
    await promise;
  });

  it('passes Blob responses through without key conversion', async () => {
    const source = new Blob(['legajo,nombre\n11999,Patricia'], { type: 'text/csv' });

    const promise = firstValueFrom(http.get('/api/export', { responseType: 'blob' }));
    const request = httpTesting.expectOne('/api/export');
    request.flush(source);
    const response = await promise;

    expect(response).toBe(source);
    expect(await response.text()).toBe('legajo,nombre\n11999,Patricia');
  });
});
