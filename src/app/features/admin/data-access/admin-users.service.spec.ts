import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API } from '../../../core/config/api.config';
import {
  caseConverterInterceptor,
  SKIP_CASE_CONVERSION,
} from '../../../core/interceptors/case-converter.interceptor';
import { WhitelistEntry, WhitelistPageResponse, WhitelistRequest } from './admin-users.model';
import { AdminUsersService } from './admin-users.service';

describe('AdminUsersService whitelist pagination', () => {
  let service: AdminUsersService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AdminUsersService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('requests page zero with size ten by default and returns the typed page unchanged', () => {
    const response: WhitelistPageResponse = {
      content: Array.from({ length: 10 }, (_, index): WhitelistEntry => ({
        id: `entry-${index}`,
        email: `professor-${index}@example.com`,
        role: 'PROFESSOR',
        createdAt: '2026-09-30T12:00:00Z',
      })),
      page: 0,
      size: 10,
      totalElements: 23,
      totalPages: 3,
    };
    let result: WhitelistPageResponse | undefined;
    service.listWhitelist().subscribe(value => (result = value));
    const request = http.expectOne(`${API.whitelist}?page=0&size=10`);
    expect(request.request.method).toBe('GET');
    request.flush(response);
    expect(result).toEqual(response);
  });

  it('sends the requested page and size as query parameters', () => {
    service.listWhitelist(2, 10).subscribe();
    const request = http.expectOne(`${API.whitelist}?page=2&size=10`);
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('size')).toBe('10');
    request.flush({
      content: Array.from({ length: 3 }, (_, index): WhitelistEntry => ({
        id: `entry-${20 + index}`,
        email: `professor-${20 + index}@example.com`,
        role: 'PROFESSOR',
        createdAt: '2026-09-30T12:00:00Z',
      })),
      page: 2,
      size: 10,
      totalElements: 23,
      totalPages: 3,
    });
  });
});

describe('AdminUsersService · whitelist request contract', () => {
  let service: AdminUsersService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(AdminUsersService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads EXPIRED and expiresAt from the unchanged list endpoint', () => {
    const rows: WhitelistRequest[] = [
      {
        id: 'request-1',
        email: 'person@utn.edu.ar',
        status: 'EXPIRED',
        createdAt: '2030-01-01T00:00:00Z',
        expiresAt: '2030-01-08T00:00:00Z',
      },
    ];
    let response: WhitelistRequest[] | undefined;
    service.listWhitelistRequests().subscribe(value => (response = value));
    const request = http.expectOne('/api/users/whitelist/requests');
    expect(request.request.method).toBe('GET');
    request.flush(rows);
    expect(response).toEqual(rows);
    expect(response?.[0].expiresAt).toBe('2030-01-08T00:00:00Z');
  });

  for (const body of [{ approve: true }, { approve: false, rejectionReason: 'No corresponde' }]) {
    it(`preserves the PATCH endpoint and camelCase body for approve=${body.approve}`, () => {
      service.reviewWhitelistRequest('request-1', body).subscribe();
      const request = http.expectOne('/api/users/whitelist/requests/request-1');
      expect(request.request.method).toBe('PATCH');
      expect(request.request.body).toEqual(body);
      expect(request.request.context.get(SKIP_CASE_CONVERSION)).toBe(true);
      request.flush(null);
    });
  }

  it('preserves the existing creation endpoint and payload', () => {
    const body = { email: 'person@utn.edu.ar', reason: 'Nueva solicitud' };
    service.createWhitelistRequest(body).subscribe();
    const request = http.expectOne('/api/users/whitelist/requests');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(body);
    request.flush({ id: 'request-2' });
  });
});
