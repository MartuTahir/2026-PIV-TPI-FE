import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API } from '../../../core/config/api.config';
import { SKIP_ERROR_TOAST } from '../../../core/http/http-context-tokens';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { OrganizationDomainsService } from './organization-domains.service';

describe('OrganizationDomainsService', () => {
  let http: HttpTestingController;
  let service: OrganizationDomainsService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(OrganizationDomainsService);
  });

  afterEach(() => http.verify({ ignoreCancelled: true }));

  it('reads the current organization email-domain policy', async () => {
    const resource = TestBed.runInInjectionContext(() => service.currentOrganization());
    TestBed.tick();

    const request = http.expectOne(API.myOrganizationEmailDomains);
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({ organization_id: 'org-1', allowed_email_domains: ['example.edu'] });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(resource.value()).toEqual({
      organizationId: 'org-1',
      allowedEmailDomains: ['example.edu'],
    });
  });

  it('previews impact and saves the normalized domain list with the M45 contract', () => {
    let impact: unknown;
    service.previewCurrentOrganization(['frc.utn.edu.ar']).subscribe(value => (impact = value));
    const preview = http.expectOne(API.myOrganizationEmailDomainsImpact);
    expect(preview.request.method).toBe('POST');
    expect(preview.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(preview.request.body).toEqual({ domains: ['frc.utn.edu.ar'] });
    preview.flush({
      accounts_total: 12,
      accounts_outside: 2,
      domains_in_use_elsewhere: { 'frc.utn.edu.ar': 3 },
    });
    expect(impact).toEqual({
      accountsTotal: 12,
      accountsOutside: 2,
      domainsInUseElsewhere: { 'frc.utn.edu.ar': 3 },
    });

    service.updateCurrentOrganization(['frc.utn.edu.ar']).subscribe();
    const update = http.expectOne(API.myOrganizationEmailDomains);
    expect(update.request.method).toBe('PUT');
    expect(update.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(update.request.body).toEqual({ domains: ['frc.utn.edu.ar'] });
    update.flush(null, { status: 204, statusText: 'No Content' });
  });
});
