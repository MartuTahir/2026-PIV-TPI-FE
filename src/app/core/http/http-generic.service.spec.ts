import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { HttpGenericService } from './http-generic.service';

describe('HttpGenericService.deleteWithBody', () => {
  let service: HttpGenericService;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(HttpGenericService);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('sends a DELETE that carries the body', () => {
    service
      .deleteWithBody<void, { reason: string }>('/api/users/u-1', { reason: 'left' })
      .subscribe();

    const req = controller.expectOne(r => r.method === 'DELETE' && r.url === '/api/users/u-1');
    expect(req.request.body).toEqual({ reason: 'left' });
    req.flush(null);
  });

  it('puts the base url in front of an endpoint that does not start with it', () => {
    service.deleteWithBody<void, { reason: string }>('users/u-1', { reason: 'left' }).subscribe();

    const req = controller.expectOne(r => r.method === 'DELETE');
    expect(req.request.url).toBe('/api/users/u-1');
    req.flush(null);
  });

  it('keeps the options of the call, such as the request headers', () => {
    service
      .deleteWithBody<void, { reason: string }>(
        '/api/users/u-1',
        { reason: 'left' },
        { headers: { 'X-Test': '1' } },
      )
      .subscribe();

    const req = controller.expectOne(r => r.method === 'DELETE');
    expect(req.request.headers.get('X-Test')).toBe('1');
    req.flush(null);
  });
});
