import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { API } from '../../../core/config/api.config';
import { SKIP_ERROR_TOAST } from '../../../core/http/http-context-tokens';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { PlatformOrganizationsService } from './platform-organizations.service';

describe('PlatformOrganizationsService', () => {
  let http: HttpTestingController;
  let service: PlatformOrganizationsService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(PlatformOrganizationsService);
  });

  afterEach(() => http.verify({ ignoreCancelled: true }));

  it('reads the whole directory quietly: the platform home shows a failed read itself', () => {
    TestBed.runInInjectionContext(() => service.all(() => true));
    TestBed.tick();

    const request = http.expectOne(`${API.platformOrganizations}?page=0&size=100`);
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({ items: [], page: 0, size: 100, total_elements: 0, total_pages: 1 });
  });

  it('loads the requested page and maps the Users snake_case page contract', async () => {
    const query = signal({ page: 0, size: 20 });
    const resource = TestBed.runInInjectionContext(() => service.page(query));
    TestBed.tick();

    const request = http.expectOne(`${API.platformOrganizations}?page=0&size=20`);
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({
      items: [
        {
          id: 'org-1',
          slug: 'engineering',
          name: 'Engineering',
          status: 'ACTIVE',
          created_at: '2026-10-01T00:00:00Z',
          updated_at: '2026-10-02T00:00:00Z',
          initial_admin_invitation_id: 'inv-1',
          initial_admin_invitation: null,
        },
      ],
      page: 0,
      size: 20,
      total_elements: 21,
      total_pages: 2,
    });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(resource.value()?.items[0]?.createdAt).toBe('2026-10-01T00:00:00Z');
    expect(resource.value()?.totalElements).toBe(21);
    expect(resource.value()?.totalPages).toBe(2);
  });

  it('reloads the list when the zero-based page query changes', () => {
    const query = signal({ page: 0, size: 20 });
    TestBed.runInInjectionContext(() => service.page(query));
    TestBed.tick();
    const firstPage = http.expectOne(`${API.platformOrganizations}?page=0&size=20`);

    query.set({ page: 1, size: 10 });
    TestBed.tick();

    expect(firstPage.cancelled).toBe(true);
    http.expectOne(`${API.platformOrganizations}?page=1&size=10`).flush({
      items: [],
      page: 1,
      size: 10,
      total_elements: 21,
      total_pages: 3,
    });
  });

  it('loads an organization by id and converts its invitation details', async () => {
    const id = signal<string | undefined>('org-1');
    const resource = TestBed.runInInjectionContext(() => service.organization(id));
    TestBed.tick();

    const request = http.expectOne(API.platformOrganization('org-1'));
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({
      id: 'org-1',
      slug: 'engineering',
      name: 'Engineering',
      status: 'ACTIVE',
      created_at: '2026-10-01T00:00:00Z',
      updated_at: '2026-10-02T00:00:00Z',
      initial_admin_invitation_id: 'inv-1',
      initial_admin_invitation: {
        id: 'inv-1',
        email: 'admin@example.com',
        role: 'ADMIN',
        state: 'ISSUED',
        expires_at: '2026-10-08T00:00:00Z',
      },
    });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(resource.value()?.initialAdminInvitation?.email).toBe('admin@example.com');
    expect(resource.value()?.initialAdminInvitation?.expiresAt).toBe('2026-10-08T00:00:00Z');
  });

  it('creates an organization with the initial administrator email in snake_case', () => {
    let createdId: string | undefined;
    service
      .create({
        slug: 'engineering',
        name: 'Engineering',
        initialAdminEmail: 'admin@example.com',
      })
      .subscribe(result => (createdId = result.id));

    const request = http.expectOne(API.platformOrganizations);
    expect(request.request.method).toBe('POST');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(request.request.body).toEqual({
      slug: 'engineering',
      name: 'Engineering',
      initial_admin_email: 'admin@example.com',
    });
    request.flush({
      id: 'org-1',
      slug: 'engineering',
      name: 'Engineering',
      status: 'ACTIVE',
      created_at: '2026-10-01T00:00:00Z',
      updated_at: '2026-10-01T00:00:00Z',
      initial_admin_invitation_id: 'inv-1',
      initial_admin_invitation: {
        id: 'inv-1',
        email: 'admin@example.com',
        role: 'ADMIN',
        state: 'ISSUED',
        expires_at: '2026-10-08T00:00:00Z',
      },
    });

    expect(createdId).toBe('org-1');
  });

  it('suspends an organization through its dedicated POST action', () => {
    service.suspend('org-1').subscribe();

    const request = http.expectOne(API.suspendPlatformOrganization('org-1'));
    expect(request.request.method).toBe('POST');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(request.request.body).toEqual({});
    request.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('reactivates an organization through its dedicated POST action', () => {
    service.reactivate('org-1').subscribe();

    const request = http.expectOne(API.reactivatePlatformOrganization('org-1'));
    expect(request.request.method).toBe('POST');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(request.request.body).toEqual({});
    request.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('replaces the complete allowed email-domain list', () => {
    service
      .updateAllowedEmailDomains('org-1', {
        allowedEmailDomains: ['frc.utn.edu.ar', 'example.edu'],
      })
      .subscribe();

    const request = http.expectOne(API.platformOrganizationEmailDomains('org-1'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(request.request.body).toEqual({
      allowed_email_domains: ['frc.utn.edu.ar', 'example.edu'],
    });
    request.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('puts the branding with snake_case fields', () => {
    service
      .updateBranding('org-1', {
        displayName: 'Ingeniería',
        logoUrl: 'https://cdn.example.com/logo.png',
        primaryColor: null,
      })
      .subscribe();

    const request = http.expectOne(API.platformOrganizationBranding('org-1'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(request.request.body).toEqual({
      display_name: 'Ingeniería',
      logo_url: 'https://cdn.example.com/logo.png',
      primary_color: null,
    });
    request.flush(null, { status: 204, statusText: 'No Content' });
  });
});
