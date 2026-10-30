import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';
import { GlobalGitIntegrationService } from './global-git-integration.service';

const ENDPOINT = '/api/backoffice/git-integrations/global-repository';

describe('GlobalGitIntegrationService', () => {
  let service: GlobalGitIntegrationService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(GlobalGitIntegrationService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('starts a Backoffice installation without a user-supplied organization and converts the response', () => {
    let response: unknown;
    service.startInstallation().subscribe(value => (response = value));
    const request = http.expectOne(`${ENDPOINT}/installations`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({
      authorization_url: 'https://github.com/apps/example/installations/new?state=opaque',
      expires_at: '2026-10-24T12:00:00Z',
    });
    expect(response).toEqual({
      authorizationUrl: 'https://github.com/apps/example/installations/new?state=opaque',
      expiresAt: '2026-10-24T12:00:00Z',
    });
  });

  it('loads the administrative endpoint and converts canonical fields without calling resolved or Courses', async () => {
    const resource = TestBed.runInInjectionContext(() => service.integrationResource());
    TestBed.tick();
    const request = http.expectOne(ENDPOINT);
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({
      provider: 'GITHUB',
      organization: 'canonical-org',
      api_base_url: 'https://api.github.com',
      installation_id: 123,
      enabled: false,
      status: 'ACTIVE',
      updated_at: '2026-10-24T12:00:00Z',
    });
    await Promise.resolve();
    expect(resource.value()?.organization).toBe('canonical-org');
    expect(resource.value()?.installationId).toBe(123);
    expect(resource.value()?.enabled).toBe(false);
    resource.destroy();
  });
});
