import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '../../../../core/models/problem-details.model';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { PlatformOrganization } from '../../data-access/platform-organizations.models';
import { PlatformOrganizationsService } from '../../data-access/platform-organizations.service';
import { PlatformOrganizationDetailPageComponent } from './platform-organization-detail-page.component';

const activeOrganization: PlatformOrganization = {
  id: 'org-1',
  slug: 'engineering',
  name: 'Engineering',
  status: 'ACTIVE',
  createdAt: '2026-10-01T00:00:00Z',
  updatedAt: '2026-10-02T00:00:00Z',
  initialAdminInvitationId: 'inv-1',
  initialAdminInvitation: {
    id: 'inv-1',
    email: 'admin@example.com',
    role: 'ADMIN',
    state: 'ISSUED',
    expiresAt: '2026-10-08T00:00:00Z',
  },
  allowedEmailDomains: ['example.com'],
};

describe('PlatformOrganizationDetailPageComponent', () => {
  let fixture: ComponentFixture<PlatformOrganizationDetailPageComponent>;
  let suspend: ReturnType<typeof vi.fn>;
  let reactivate: ReturnType<typeof vi.fn>;
  const suspendPermission = signal(true);
  const domainPermission = signal(false);
  const brandPermission = signal(false);
  let updateBranding: ReturnType<typeof vi.fn>;
  const resource = {
    value: signal<PlatformOrganization | undefined>(activeOrganization),
    error: signal<unknown>(null),
    hasValue: signal(true),
    isLoading: signal(false),
    reload: vi.fn(),
  };

  beforeEach(() => {
    resource.value.set(activeOrganization);
    resource.error.set(null);
    resource.hasValue.set(true);
    resource.isLoading.set(false);
    resource.reload.mockClear();
    suspendPermission.set(true);
    domainPermission.set(false);
    brandPermission.set(false);
    updateBranding = vi.fn((): Observable<void> => of(undefined));
    suspend = vi.fn((): Observable<void> => of(undefined));
    reactivate = vi.fn((): Observable<void> => of(undefined));
    const updateAllowedEmailDomains = vi.fn((): Observable<void> => of(undefined));

    TestBed.configureTestingModule({
      imports: [PlatformOrganizationDetailPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string): boolean =>
              capability === 'suspendPlatformOrganization'
                ? suspendPermission()
                : capability === 'createPlatformOrganization'
                  ? brandPermission()
                  : capability === 'managePlatformOrganizationDomains' && domainPermission(),
          },
        },
        {
          provide: PlatformOrganizationsService,
          useValue: {
            organization: vi.fn(() => resource),
            suspend,
            reactivate,
            updateAllowedEmailDomains,
            updateBranding,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(PlatformOrganizationDetailPageComponent);
    fixture.componentRef.setInput('organizationId', 'org-1');
    fixture.detectChanges();
  });

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function clickAction(label: string): void {
    const action = Array.from(root().querySelectorAll('generic-button')).find(button =>
      button.textContent?.includes(label),
    );
    action?.dispatchEvent(new Event('click', { bubbles: true }));
    fixture.detectChanges();
  }

  function confirmSuspension(): void {
    Array.from(root().querySelectorAll<HTMLButtonElement>('generic-confirm-modal button'))
      .find(button => button.textContent?.trim() === 'Suspender organización')
      ?.click();
    fixture.detectChanges();
  }

  it('prioritizes identity, state and domain policy before secondary appearance settings', () => {
    const header = root().querySelector('.page-header');
    const domains = root().querySelector('.domain-policy');
    const brand = root().querySelector('.brand-policy');

    expect(header?.textContent).toContain('Engineering');
    expect(header?.textContent).toContain('Activa');
    expect(header?.textContent).toContain('engineering');
    expect(domains).not.toBeNull();
    expect(brand).not.toBeNull();
    expect(
      domains!.compareDocumentPosition(brand!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(root().querySelector('generic-data-list')).not.toBeNull();
    expect(root().querySelectorAll('h1')).toHaveLength(1);
  });

  it('keeps branding edits mounted and unchanged while its disclosure is closed and reopened', () => {
    brandPermission.set(true);
    fixture.detectChanges();
    fixture.componentInstance.displayName.set('Draft identity');
    fixture.detectChanges();
    const disclosure = root().querySelector('generic-disclosure.brand-settings');
    const toggle = disclosure?.querySelector<HTMLButtonElement>('button[aria-expanded]');
    const input = disclosure?.querySelector<HTMLInputElement>('input[name="displayName"]');

    expect(disclosure).not.toBeNull();
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    toggle?.click();
    fixture.detectChanges();
    toggle?.click();
    fixture.detectChanges();
    toggle?.click();
    fixture.detectChanges();

    expect(disclosure?.querySelector('input[name="displayName"]')).toBe(input);
    expect(input?.value).toBe('Draft identity');
    expect(updateBranding).not.toHaveBeenCalled();
  });

  it('keeps the branding editor open when an invalid logo is corrected', () => {
    brandPermission.set(true);
    fixture.detectChanges();
    const disclosure = root().querySelector('generic-disclosure.brand-settings');
    const toggle = disclosure?.querySelector<HTMLButtonElement>('button[aria-expanded]');
    toggle?.click();
    fixture.detectChanges();

    fixture.componentInstance.logoUrl.set('javascript:alert(1)');
    fixture.detectChanges();
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');

    fixture.componentInstance.logoUrl.set('https://cdn.example.com/logo.png');
    fixture.detectChanges();

    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.componentInstance.logoUrl()).toBe('https://cdn.example.com/logo.png');
    expect(updateBranding).not.toHaveBeenCalled();
  });

  it('renders the organization detail and exposes lifecycle actions only with suspend permission', () => {
    expect(root().textContent).toContain('Engineering');
    expect(root().textContent).toContain('admin@example.com');
    expect(root().textContent).toContain('Activa');
    expect(root().textContent).toContain('example.com');
    expect(root().textContent).toContain('Suspender organización');

    suspendPermission.set(false);
    fixture.detectChanges();
    expect(root().textContent).not.toContain('Suspender organización');
  });

  it('lets platform writers replace the allowed domains and keeps the list read-only otherwise', () => {
    domainPermission.set(true);
    fixture.detectChanges();
    expect(fixture.componentInstance.allowedEmailDomains()).toEqual(['example.com']);
    const removeDomain = root().querySelector('app-allowed-domain-list generic-button');
    expect(removeDomain?.getAttribute('title')).toContain('Quitar');
    removeDomain?.dispatchEvent(new Event('click', { bubbles: true }));
    fixture.componentInstance.allowedDomainDraft.set('Example.edu');
    fixture.detectChanges();
    const addDomain = Array.from(root().querySelectorAll('generic-button')).find(button =>
      button.textContent?.includes('Agregar dominio'),
    );
    addDomain?.dispatchEvent(new Event('click', { bubbles: true }));
    fixture.detectChanges();
    root()
      .querySelector('form.domain-form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(
      TestBed.inject(PlatformOrganizationsService).updateAllowedEmailDomains,
    ).toHaveBeenCalledWith('org-1', { allowedEmailDomains: ['example.edu'] });
    expect(root().textContent).toContain('Se actualizaron los dominios de email permitidos.');
  });

  it('requires an explicit confirmation before suspending and refreshes after success', () => {
    clickAction('Suspender organización');
    expect(root().querySelector('generic-confirm-modal [role="alertdialog"]')).not.toBeNull();
    expect(suspend).not.toHaveBeenCalled();

    confirmSuspension();

    expect(suspend).toHaveBeenCalledWith('org-1');
    expect(resource.reload).toHaveBeenCalledOnce();
    expect(root().textContent).toContain('La organización quedó suspendida');
    expect(root().querySelector('generic-confirm-modal [role="alertdialog"]')).toBeNull();
  });

  it('shows the suspension warning and both actions in the confirmation dialog', () => {
    clickAction('Suspender organización');

    const dialog = root().querySelector<HTMLElement>('generic-confirm-modal [role="alertdialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain(
      'Se van a revocar las sesiones de esta organización y sus integrantes no podrán ingresar hasta que la reactives.',
    );
    expect(dialog?.textContent).toContain('Cancelar');
    expect(dialog?.textContent).toContain('Suspender organización');
    expect(dialog?.querySelectorAll('button')).toHaveLength(2);
  });

  it('lets the person cancel the suspension confirmation without sending a request', () => {
    clickAction('Suspender organización');
    const dialog = root().querySelector<HTMLElement>('generic-confirm-modal [role="alertdialog"]');
    expect(dialog).not.toBeNull();
    Array.from(dialog?.querySelectorAll<HTMLButtonElement>('button') ?? [])
      .find(button => button.textContent?.trim() === 'Cancelar')
      ?.click();
    fixture.detectChanges();

    expect(suspend).not.toHaveBeenCalled();
    expect(root().querySelector('generic-confirm-modal [role="alertdialog"]')).toBeNull();
  });

  it('shows a permission error when suspension returns 403', () => {
    suspend.mockReturnValueOnce(
      throwError(
        () =>
          new ApiError(
            {
              type: '/errors/access-denied',
              title: 'Forbidden',
              status: 403,
              detail: 'denied',
              instance: '/api/users/platform/organizations/org-1/suspend',
              requestId: 'request-1',
            },
            'access-denied',
          ),
      ),
    );
    clickAction('Suspender organización');
    confirmSuspension();

    expect(root().textContent).toContain('Tu cuenta no tiene el permiso necesario.');
    expect(root().querySelector('generic-confirm-modal [role="alertdialog"]')).toBeNull();
  });

  it('reactivates a suspended organization and announces that members must sign in again', () => {
    resource.value.set({ ...activeOrganization, status: 'SUSPENDED' });
    fixture.detectChanges();
    clickAction('Reactivar organización');

    expect(reactivate).toHaveBeenCalledWith('org-1');
    expect(resource.reload).toHaveBeenCalledOnce();
    expect(root().textContent).toContain('Sus integrantes tienen que iniciar sesión de nuevo.');
  });

  it('shows a loading state while organization details are unavailable', () => {
    resource.value.set(undefined);
    resource.hasValue.set(false);
    resource.isLoading.set(true);
    fixture.detectChanges();

    expect(root().querySelector('.loading-detail[aria-busy="true"]')).not.toBeNull();
    expect(root().querySelector('generic-skeleton')).not.toBeNull();
  });

  it('shows a neutral not-found state for a 404 detail response', () => {
    resource.error.set(new HttpErrorResponse({ status: 404, statusText: 'Not Found' }));
    fixture.detectChanges();

    expect(root().textContent).toContain('No encontramos esta organización');
    expect(root().textContent).not.toContain('Not Found');
  });

  it('shows the current brand read-only without write permission', () => {
    resource.value.set({ ...activeOrganization, displayName: 'Ingeniería UTN' });
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-organization-brand-preview')?.textContent).toContain(
      'Ingeniería UTN',
    );
    expect(element.querySelector('input[name="logoUrl"]')).toBeNull();
  });

  it('lets platform writers save the display name and logo', () => {
    brandPermission.set(true);
    resource.value.set({ ...activeOrganization, primaryColor: '#123456' });
    fixture.detectChanges();
    fixture.componentInstance.displayName.set(' Ingeniería ');
    fixture.componentInstance.logoUrl.set('https://cdn.example.com/logo.png');
    fixture.detectChanges();

    const form = (fixture.nativeElement as HTMLElement).querySelector('form[aria-busy]');
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(updateBranding).toHaveBeenCalledWith('org-1', {
      displayName: 'Ingeniería',
      logoUrl: 'https://cdn.example.com/logo.png',
      primaryColor: '#123456',
    });
    expect(resource.reload).toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'La marca de la organización quedó actualizada.',
    );
  });

  it('does not send an invalid logo URL', () => {
    brandPermission.set(true);
    fixture.detectChanges();
    fixture.componentInstance.logoUrl.set('javascript:alert(1)');
    (fixture.nativeElement as HTMLElement)
      .querySelector('form[aria-busy]')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(updateBranding).not.toHaveBeenCalled();
  });
});
