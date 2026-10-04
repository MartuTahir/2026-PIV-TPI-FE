import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API } from '../../../core/config/api.config';
import { WhitelistEntry, WhitelistPageResponse } from './admin-users.model';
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
