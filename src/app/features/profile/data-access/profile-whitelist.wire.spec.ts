import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { WhitelistRequest } from '../../admin/data-access/admin-users.model';
import { AdminUsersService } from '../../admin/data-access/admin-users.service';
import { ProfileService } from './profile.service';

describe('Whitelist requests (users-service wire contract)', () => {
  let service: ProfileService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(ProfileService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('posts the self-service request to /api/users/whitelist/requests', () => {
    let response: WhitelistRequest | undefined;
    service
      .createWhitelistRequest({ email: 'prof@utn.edu.ar', reason: 'Nuevo profesor' })
      .subscribe(value => (response = value));

    const req = http.expectOne('/api/users/whitelist/requests');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'prof@utn.edu.ar', reason: 'Nuevo profesor' });
    req.flush({ id: 'wr-1' });

    expect(response?.id).toBe('wr-1');
  });

  it('sends the whitelist rejection reason in snake_case', () => {
    TestBed.inject(AdminUsersService)
      .reviewWhitelistRequest('wr-1', {
        approve: false,
        rejectionReason: 'Missing justification',
      })
      .subscribe();

    const req = http.expectOne('/api/users/whitelist/requests/wr-1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({
      approve: false,
      rejection_reason: 'Missing justification',
    });
    expect(req.request.body).not.toHaveProperty('rejectionReason');
    req.flush(null);
  });

  it('reads the whitelist rejection reason from snake_case as camelCase', () => {
    let response: WhitelistRequest[] | undefined;
    TestBed.inject(AdminUsersService)
      .listWhitelistRequests()
      .subscribe(value => (response = value));

    const req = http.expectOne('/api/users/whitelist/requests');
    expect(req.request.method).toBe('GET');
    req.flush([
      {
        id: 'wr-1',
        email: 'prof@utn.edu.ar',
        status: 'REJECTED',
        rejection_reason: 'Missing justification',
      },
    ]);

    expect(response?.[0].rejectionReason).toBe('Missing justification');
    expect(response?.[0]).not.toHaveProperty('rejection_reason');
  });
});
