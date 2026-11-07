import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { toZonedInstant, type CoinGrantsAuditQuery } from './coin-grants-audit.models';
import { CoinGrantsAuditService } from './coin-grants-audit.service';

const QUERY: CoinGrantsAuditQuery = {
  courseId: '',
  requestedBy: '',
  studentId: '',
  from: '',
  to: '',
  page: 0,
  pageSize: 10,
};

describe('toZonedInstant', () => {
  it('turns a local day and time into an instant with its zone', () => {
    const instant = toZonedInstant('2026-11-07T00:00');
    expect(instant).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(new Date(instant).getTime()).toBe(new Date('2026-11-07T00:00').getTime());
  });

  it('leaves an empty or broken bound empty', () => {
    expect(toZonedInstant('')).toBe('');
    expect(toZonedInstant('no es fecha')).toBe('');
  });
});

describe('CoinGrantsAuditService', () => {
  let service: CoinGrantsAuditService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CoinGrantsAuditService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function ask(query: CoinGrantsAuditQuery): URLSearchParams {
    TestBed.runInInjectionContext(() => service.entriesResource(() => query));
    TestBed.tick();
    const request = http.expectOne(r => r.url.endsWith('/accounting/coin-grants/entries'));
    request.flush({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
    return new URLSearchParams(request.request.params.toString());
  }

  it('asks only the page without filters', () => {
    const params = ask(QUERY);
    expect([...params.keys()].sort()).toEqual(['page', 'size']);
  });

  it('sends every filter in snake_case', () => {
    const params = ask({
      ...QUERY,
      courseId: 'c1',
      requestedBy: 'p1',
      studentId: 's1',
      from: '2026-11-01T03:00:00.000Z',
      to: '2026-11-08T03:00:00.000Z',
      page: 2,
      pageSize: 25,
    });
    expect(Object.fromEntries(params)).toEqual({
      page: '2',
      size: '25',
      course_id: 'c1',
      requested_by: 'p1',
      student_id: 's1',
      from: '2026-11-01T03:00:00.000Z',
      to: '2026-11-08T03:00:00.000Z',
    });
  });
});
