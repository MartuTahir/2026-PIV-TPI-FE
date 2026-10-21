import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { OrganizationContextService } from '../organization/organization-context.service';
import { TokenStoreService } from '../services/token-store.service';
import { authOrganizationInterceptor } from './auth-organization.interceptor';

describe('authOrganizationInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let router: { url: string };

  beforeEach(() => {
    router = { url: '/o/tup/login' };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authOrganizationInterceptor])),
        provideHttpClientTesting(),
        { provide: Router, useValue: router },
        { provide: OrganizationContextService, useValue: { slug: () => 'tup' } },
        { provide: TokenStoreService, useValue: { organizationSlug: () => null } },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    controller.verify();
    TestBed.resetTestingModule();
  });

  it('attaches the organization slug to public auth commands and OAuth start requests', () => {
    http.post('/api/users/public/auth/login', { email: 'ana@example.com' }).subscribe();
    const login = controller.expectOne('/api/users/public/auth/login');
    expect(login.request.body).toEqual({ email: 'ana@example.com', organizationSlug: 'tup' });
    login.flush({});

    http.post('/api/users/me/git-links/GITHUB/start', {}).subscribe();
    const oauth = controller.expectOne('/api/users/me/git-links/GITHUB/start');
    expect(oauth.request.body).toEqual({ organizationSlug: 'tup' });
    oauth.flush({});
  });

  it('uses the platform namespace for platform authentication', () => {
    router.url = '/platform/login';
    http.post('/api/users/public/auth/login', { email: 'platform@example.com' }).subscribe();
    const login = controller.expectOne('/api/users/public/auth/login');
    expect(login.request.body).toEqual({ email: 'platform@example.com', namespace: 'platform' });
    login.flush({});
  });
});
