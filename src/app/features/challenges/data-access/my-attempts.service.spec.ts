import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { MyAttemptsQuery } from './my-attempts.models';
import { MyAttemptsService } from './my-attempts.service';

describe('MyAttemptsService', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify({ ignoreCancelled: true }));

  it('loads a single unified page and maps snake_case pagination without accepting a student id', async () => {
    const query = signal<MyAttemptsQuery>({
      page: 0,
      size: 12,
      search: 'Arrays & lists',
      status: '',
      type: '',
    });
    const resource = TestBed.runInInjectionContext(() =>
      TestBed.inject(MyAttemptsService).resource(query),
    );
    TestBed.tick();
    const request = http.expectOne(req => req.url.startsWith('/api/engine-challenge/attempts/me?'));
    const params = new URL(request.request.url, 'https://test.invalid').searchParams;
    expect(params.get('search')).toBe('Arrays & lists');
    expect(params.has('studentId')).toBe(false);
    request.flush({ content: [], page: 0, size: 12, total_elements: 25, total_pages: 3 });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(resource.value()?.pagination.totalItems).toBe(25);
    expect(resource.value()?.pagination.pageSize).toBe(12);
    expect(resource.value()?.data).toEqual([]);
  });

  it('cancels stale pages when filters change', () => {
    const query = signal<MyAttemptsQuery>({ page: 0, size: 12, search: '', status: '', type: '' });
    TestBed.runInInjectionContext(() => TestBed.inject(MyAttemptsService).resource(query));
    TestBed.tick();
    const previous = http.expectOne(req =>
      req.url.startsWith('/api/engine-challenge/attempts/me?'),
    );
    query.set({ ...query(), page: 1, type: 'PRACTICAL', status: 'STARTED' });
    TestBed.tick();
    expect(previous.cancelled).toBe(true);
    http
      .expectOne(
        req =>
          req.url.includes('page=1') &&
          req.url.includes('type=PRACTICAL') &&
          req.url.includes('status=STARTED'),
      )
      .flush({ content: [], page: 1, size: 12, total_elements: 0, total_pages: 0 });
  });
});
