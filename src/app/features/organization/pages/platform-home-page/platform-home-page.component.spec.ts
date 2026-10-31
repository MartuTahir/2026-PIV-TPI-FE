import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PlatformOrganizationPage } from '../../data-access/platform-organizations.models';
import { PlatformOrganizationsService } from '../../data-access/platform-organizations.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { PlatformHomePageComponent } from './platform-home-page.component';

const samplePage: PlatformOrganizationPage = {
  items: [
    {
      id: 'org-1',
      slug: 'engineering',
      name: 'Engineering',
      status: 'ACTIVE',
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-10-02T00:00:00Z',
      initialAdminInvitationId: 'inv-1',
      initialAdminInvitation: null,
      allowedEmailDomains: ['example.edu'],
    },
  ],
  page: 0,
  size: 20,
  totalElements: 21,
  totalPages: 2,
};

describe('PlatformHomePageComponent', () => {
  const resource = {
    value: signal<PlatformOrganizationPage | undefined>(samplePage),
    error: signal<unknown>(null),
    hasValue: signal(true),
    isLoading: signal(false),
    reload: vi.fn(),
  };
  const readPermission = signal(true);
  const createPermission = signal(false);

  beforeEach(() => {
    resource.value.set(samplePage);
    resource.error.set(null);
    resource.hasValue.set(true);
    resource.isLoading.set(false);
    resource.reload.mockClear();
    readPermission.set(true);
    createPermission.set(false);
    globalThis.localStorage?.clear();

    TestBed.configureTestingModule({
      imports: [PlatformHomePageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: AuthService,
          useValue: { logout: vi.fn(() => ({ subscribe: vi.fn() })) },
        },
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string): boolean => {
              if (capability === 'readPlatformOrganizations') return readPermission();
              if (capability === 'createPlatformOrganization') return createPermission();
              return false;
            },
          },
        },
        {
          provide: PlatformOrganizationsService,
          useValue: { page: vi.fn(() => resource) },
        },
      ],
    });
  });

  it('renders the paged organization list and details navigation for readers', () => {
    const fixture = TestBed.createComponent(PlatformHomePageComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).toContain('Engineering');
    expect(root.textContent).toContain('Activa');
    expect(root.querySelector('generic-table table')).not.toBeNull();
    expect(root.querySelector('generic-pagination')).not.toBeNull();
    expect(root.querySelector('a[href="/platform/organizations/org-1"]')).not.toBeNull();
  });

  it('keeps the organization name as a link without an underline', () => {
    const fixture = TestBed.createComponent(PlatformHomePageComponent);
    fixture.detectChanges();
    const link = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      '.organization-link',
    );

    expect(link?.getAttribute('href')).toBe('/platform/organizations/org-1');
    expect(getComputedStyle(link!).textDecoration).toBe('none');
  });

  it('shows translated view labels and results with organization-specific detail links', () => {
    const fixture = TestBed.createComponent(PlatformHomePageComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).not.toContain('common.viewToggle.');
    expect(root.textContent).not.toContain('common.pagination.');
    expect(root.querySelector('[role="status"]')?.textContent).toContain('1–1 de 21');
    expect(root.querySelector('a[aria-label="Ver detalles de Engineering"]')).not.toBeNull();
    expect(root.querySelectorAll('h1')).toHaveLength(1);
  });

  it('keeps every server-page row visible without adding another pager', () => {
    resource.value.set({
      ...samplePage,
      items: Array.from({ length: 20 }, (_, index) => ({
        ...samplePage.items[0],
        id: `org-${index}`,
        name: `Organization ${index}`,
      })),
    });
    const fixture = TestBed.createComponent(PlatformHomePageComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('generic-table tbody tr')).toHaveLength(20);
    expect(root.querySelectorAll('generic-pagination')).toHaveLength(1);
    expect(fixture.componentInstance.pageIndex()).toBe(0);
    expect(fixture.componentInstance.pageSize()).toBe(20);
  });

  it('retains the saved cards alternative with the same navigation and status', () => {
    localStorage.setItem('tpi.view.organization.platform-organizations', 'cards');
    const fixture = TestBed.createComponent(PlatformHomePageComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('generic-content-card')).not.toBeNull();
    expect(root.querySelector('generic-table')).toBeNull();
    expect(root.textContent).toContain('Activa');
    expect(root.querySelector('a[aria-label="Ver detalles de Engineering"]')).not.toBeNull();
  });

  it.each([
    { status: 'ACTIVE' as const, label: 'Activa' },
    { status: 'SUSPENDED' as const, label: 'Suspendida' },
  ])('groups the $status card status and detail link in a single footer', ({ status, label }) => {
    localStorage.setItem('tpi.view.organization.platform-organizations', 'cards');
    resource.value.set({
      ...samplePage,
      items: [{ ...samplePage.items[0], status }],
    });
    const fixture = TestBed.createComponent(PlatformHomePageComponent);
    fixture.detectChanges();
    const card = (fixture.nativeElement as HTMLElement).querySelector('generic-content-card');
    const footer = card?.querySelector('[footer]');

    expect(card?.querySelector('[detail]')).toBeNull();
    expect(footer?.classList.contains('organization-card-footer')).toBe(true);
    expect(footer?.querySelector('generic-badge')?.textContent).toContain(label);
    expect(footer?.querySelector('a[href="/platform/organizations/org-1"]')).not.toBeNull();
    expect(footer?.querySelector('a')?.getAttribute('aria-label')).toBe(
      'Ver detalles de Engineering',
    );
    expect(card?.querySelectorAll('[footer]')).toHaveLength(1);
  });

  it('shows the create path without exposing list data to an account without read permission', () => {
    readPermission.set(false);
    createPermission.set(true);
    const fixture = TestBed.createComponent(PlatformHomePageComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).toContain('No tenés permiso para consultar organizaciones');
    expect(root.textContent).not.toContain('Engineering');
    expect(root.querySelector('a[href="/platform/organizations/new"]')).not.toBeNull();
  });

  it('maps a forbidden list response to a localized permission message', () => {
    resource.error.set(new HttpErrorResponse({ status: 403, statusText: 'Forbidden' }));
    const fixture = TestBed.createComponent(PlatformHomePageComponent);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Tu cuenta no tiene el permiso necesario.',
    );
  });

  it('shows a loading skeleton shaped like the saved list view', () => {
    resource.value.set(undefined);
    resource.hasValue.set(false);
    resource.isLoading.set(true);
    localStorage.setItem('tpi.view.organization.platform-organizations', 'list');
    const fixture = TestBed.createComponent(PlatformHomePageComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('.loading-list[data-view="list"]')).not.toBeNull();
    expect(root.querySelector('generic-skeleton[variant="text"]')).not.toBeNull();
    expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('guides a platform reader from the empty list to organization creation', () => {
    resource.value.set({
      items: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
    });
    createPermission.set(true);
    const fixture = TestBed.createComponent(PlatformHomePageComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).toContain('Todavía no hay organizaciones');
    expect(root.querySelector('a[href="/platform/organizations/new"]')).not.toBeNull();
  });

  it('retries a failed list request', () => {
    resource.error.set(new HttpErrorResponse({ status: 503, statusText: 'Unavailable' }));
    const fixture = TestBed.createComponent(PlatformHomePageComponent);
    fixture.detectChanges();
    const retry = (fixture.nativeElement as HTMLElement).querySelector('generic-button');

    retry?.dispatchEvent(new Event('click'));
    fixture.detectChanges();

    expect(resource.reload).toHaveBeenCalledOnce();
  });
});
