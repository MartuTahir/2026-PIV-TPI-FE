import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { WhitelistRequest } from '../../admin/data-access/admin-users.model';
import { ProfileService } from './profile.service';

describe('ProfileService whitelist request (users-service wire contract)', () => {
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
});
