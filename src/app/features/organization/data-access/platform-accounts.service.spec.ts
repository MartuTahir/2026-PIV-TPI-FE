import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API } from '../../../core/config/api.config';
import { SKIP_ERROR_TOAST } from '../../../core/http/http-context-tokens';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { PlatformAccountsService } from './platform-accounts.service';

describe('PlatformAccountsService', () => {
  let http: HttpTestingController;
  let service: PlatformAccountsService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(PlatformAccountsService);
  });

  afterEach(() => http.verify({ ignoreCancelled: true }));

  it('loads a zero-based page and converts account fields from snake_case', async () => {
    const query = signal({ page: 1, size: 10 });
    const resource = TestBed.runInInjectionContext(() => service.page(query));
    TestBed.tick();

    const request = http.expectOne(`${API.platformAccounts}?page=1&size=10`);
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({
      items: [
        {
          id: 'account-1',
          email: 'operator@example.edu',
          role: 'ADMIN',
          status: 'ACTIVE',
          organization_id: null,
          created_at: '2026-10-01T00:00:00Z',
        },
      ],
      page: 1,
      size: 10,
      total_elements: 11,
      total_pages: 2,
    });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(resource.value()?.items[0]?.createdAt).toBe('2026-10-01T00:00:00Z');
    expect(resource.value()?.items[0]?.organizationId).toBeNull();
    expect(resource.value()?.totalElements).toBe(11);
  });

  it('creates a platform account and reads the generated password from the response', () => {
    let temporaryPassword = '';
    service
      .create({
        firstNames: 'Ada',
        lastNames: 'Lovelace',
        email: 'ada@example.edu',
      })
      .subscribe(account => (temporaryPassword = account.temporaryPassword));

    const request = http.expectOne(API.platformAccounts);
    expect(request.request.method).toBe('POST');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(request.request.body).toEqual({
      first_names: 'Ada',
      last_names: 'Lovelace',
      email: 'ada@example.edu',
    });
    request.flush({
      id: 'account-2',
      email: 'ada@example.edu',
      temporary_password: 'One-time-secret-123!',
      must_change_password: true,
    });

    expect(temporaryPassword).toBe('One-time-secret-123!');
  });

  it('uses the dedicated suspension and reactivation actions', () => {
    service.suspend('account-1').subscribe();
    const suspend = http.expectOne(API.suspendPlatformAccount('account-1'));
    expect(suspend.request.method).toBe('POST');
    expect(suspend.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    suspend.flush(null, { status: 204, statusText: 'No Content' });

    service.reactivate('account-1').subscribe();
    const reactivate = http.expectOne(API.reactivatePlatformAccount('account-1'));
    expect(reactivate.request.method).toBe('POST');
    expect(reactivate.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    reactivate.flush(null, { status: 204, statusText: 'No Content' });
  });
});
