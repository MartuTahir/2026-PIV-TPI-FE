import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { API } from '../../../core/config/api.config';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { WhitelistEntry, WhitelistPageResponse } from './admin-users.model';
import { AdminUsersService } from './admin-users.service';

describe('AdminUsersService (wire contract)', () => {
  let service: AdminUsersService;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(AdminUsersService);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('sends createUser in snake_case', () => {
    service
      .createUser({ firstNames: 'Ana', lastNames: 'Paz', email: 'a@utn.edu.ar', password: 'x' })
      .subscribe();

    const req = controller.expectOne(r => r.method === 'POST');
    expect(req.request.body).toEqual({
      first_names: 'Ana',
      last_names: 'Paz',
      email: 'a@utn.edu.ar',
      password: 'x',
    });
    req.flush({ id: 'u-1', first_names: 'Ana', last_names: 'Paz', account_status: 'ACTIVE' });
  });

  it('reads a snake_case response as camelCase', () => {
    let firstNames: string | undefined;
    service
      .createUser({ firstNames: 'Ana', lastNames: 'Paz', email: 'a@utn.edu.ar', password: 'x' })
      .subscribe(user => (firstNames = user.firstNames));

    controller.expectOne(r => r.method === 'POST').flush({ id: 'u-1', first_names: 'Ana' });

    expect(firstNames).toBe('Ana');
  });

  it('sends the delete confirmation body in snake_case', () => {
    service
      .deleteUser('u-1', { password: 'p', twoFactorCode: '123456', usernameConfirmation: 'ana' })
      .subscribe();

    const req = controller.expectOne(r => r.method === 'DELETE');
    expect(req.request.body).toEqual({
      password: 'p',
      two_factor_code: '123456',
      username_confirmation: 'ana',
    });
    req.flush(null);
  });

  it('sends the role change in snake_case and reads the user back as camelCase', () => {
    let accountStatus: string | undefined;
    service
      .changeRole('u-1', { roles: ['PROFESSOR'] })
      .subscribe(user => (accountStatus = user.accountStatus));

    const req = controller.expectOne(r => r.method === 'PATCH');
    expect(req.request.url).toBe(API.userRole('u-1'));
    expect(req.request.body).toEqual({ roles: ['PROFESSOR'] });
    req.flush({ id: 'u-1', first_names: 'Ana', last_names: 'Paz', account_status: 'ACTIVE' });

    expect(accountStatus).toBe('ACTIVE');
  });

  it('sends the self-service whitelist request in snake_case', () => {
    service
      .createWhitelistRequest({ email: 'p@utn.edu.ar', reason: 'new professor' })
      .subscribe();

    const req = controller.expectOne(r => r.method === 'POST' && r.url === API.whitelistRequests);
    expect(req.request.body).toEqual({ email: 'p@utn.edu.ar', reason: 'new professor' });
    req.flush({ id: 'w-1', email: 'p@utn.edu.ar', status: 'PENDING' });
  });

  it('sends the direct whitelist add in snake_case', () => {
    service.addEmailToWhitelist({ email: 'p@utn.edu.ar', role: 'PROFESSOR' }).subscribe();

    const req = controller.expectOne(r => r.method === 'POST' && r.url === API.whitelist);
    expect(req.request.body).toEqual({ email: 'p@utn.edu.ar', role: 'PROFESSOR' });
    req.flush({ id: 'w-1' });
  });

  it('reads a paginated whitelist response from snake_case', () => {
    let page: WhitelistPageResponse | undefined;
    service.listWhitelist(1, 5).subscribe(value => (page = value));

    const req = controller.expectOne(r => r.method === 'GET' && r.url === API.whitelist);
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('size')).toBe('5');
    req.flush({
      content: [
        { id: 'w-1', email: 'p@utn.edu.ar', role: 'PROFESSOR', created_at: '2026-09-30T12:00:00Z' },
      ],
      page: 1,
      size: 5,
      total_elements: 6,
      total_pages: 2,
    });

    expect(page?.totalElements).toBe(6);
    expect(page?.totalPages).toBe(2);
    expect(page?.content[0].createdAt).toBe('2026-09-30T12:00:00Z');
  });

  it('sends the whitelist review in snake_case', () => {
    service
      .reviewWhitelistRequest('w-1', { approve: false, rejectionReason: 'duplicate' })
      .subscribe();

    const req = controller.expectOne(r => r.method === 'PATCH');
    expect(req.request.url).toBe(API.whitelistRequestById('w-1'));
    expect(req.request.body).toEqual({ approve: false, rejection_reason: 'duplicate' });
    req.flush(null);
  });
});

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
