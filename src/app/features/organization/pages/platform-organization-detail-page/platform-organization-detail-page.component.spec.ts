import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '../../../../core/models/problem-details.model';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { UserCapabilitiesService } from '../../../../core/services/user-capabilities.service';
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
  const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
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
    toast.success.mockClear();
    toast.error.mockClear();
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
        { provide: ToastService, useValue: toast },
        { provide: UserCapabilitiesService, useValue: { state: (): 'ready' => 'ready' } },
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

  interface Internals {
    startEdit: () => void;
    cancelEdit: () => void;
    save: () => void;
    addAllowedDomain: () => void;
    removeAllowedDomain: (domain: string) => void;
    openSuspendConfirmation: () => void;
    confirmSuspend: () => void;
  }

  function internals(): Internals {
    return fixture.componentInstance as unknown as Internals;
  }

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

  it('offers editing only to those who can write the organization', () => {
    expect(root().textContent).not.toContain('Editar');

    domainPermission.set(true);
    fixture.detectChanges();
    expect(root().textContent).toContain('Editar');
  });

  it('edits the allowed domains and saves them together', () => {
    domainPermission.set(true);
    fixture.detectChanges();
    internals().startEdit();
    fixture.componentInstance.allowedDomainDraft.set('Example.edu');
    internals().addAllowedDomain();
    internals().removeAllowedDomain('example.com');
    fixture.detectChanges();
    internals().save();
    fixture.detectChanges();

    expect(
      TestBed.inject(PlatformOrganizationsService).updateAllowedEmailDomains,
    ).toHaveBeenCalledWith('org-1', { allowedEmailDomains: ['example.edu'] });
    expect(toast.success).toHaveBeenCalledOnce();
    expect(resource.reload).toHaveBeenCalled();
    expect(fixture.componentInstance.editing()).toBe(false);
  });

  it('discards the changes when the edit is cancelled', () => {
    brandPermission.set(true);
    fixture.detectChanges();
    internals().startEdit();
    fixture.componentInstance.displayName.set('Otro nombre');
    internals().cancelEdit();

    expect(fixture.componentInstance.displayName()).toBe('');
    expect(fixture.componentInstance.editing()).toBe(false);
    expect(updateBranding).not.toHaveBeenCalled();
  });

  it('requires an explicit confirmation before suspending and refreshes after success', () => {
    clickAction('Suspender organización');
    expect(fixture.componentInstance.suspendConfirmationOpen()).toBe(true);
    expect(root().querySelector('generic-confirm-modal')).not.toBeNull();
    expect(suspend).not.toHaveBeenCalled();

    internals().confirmSuspend();
    fixture.detectChanges();

    expect(suspend).toHaveBeenCalledWith('org-1');
    expect(resource.reload).toHaveBeenCalledOnce();
    expect(toast.success).toHaveBeenCalledOnce();
    expect(fixture.componentInstance.suspendConfirmationOpen()).toBe(false);
  });

  it('lets the person cancel the suspension confirmation without sending a request', () => {
    internals().openSuspendConfirmation();
    fixture.detectChanges();
    fixture.componentInstance.suspendConfirmationOpen.set(false);
    fixture.detectChanges();

    expect(suspend).not.toHaveBeenCalled();
    expect(root().querySelector('generic-confirm-modal')).toBeNull();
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
    internals().openSuspendConfirmation();
    internals().confirmSuspend();
    fixture.detectChanges();

    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('Tu cuenta no tiene el permiso necesario.'),
    );
    expect(fixture.componentInstance.suspendConfirmationOpen()).toBe(false);
  });

  it('reactivates a suspended organization and announces that members must sign in again', () => {
    resource.value.set({ ...activeOrganization, status: 'SUSPENDED' });
    fixture.detectChanges();
    clickAction('Reactivar organización');

    expect(reactivate).toHaveBeenCalledWith('org-1');
    expect(resource.reload).toHaveBeenCalledOnce();
    expect(toast.success).toHaveBeenCalledWith(
      expect.stringContaining('Sus integrantes tienen que iniciar sesión de nuevo.'),
    );
  });

  it('shows a loading state while organization details are unavailable', () => {
    resource.value.set(undefined);
    resource.hasValue.set(false);
    resource.isLoading.set(true);
    fixture.detectChanges();

    expect(root().querySelector('.loading[aria-busy="true"]')).not.toBeNull();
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

  it('saves the display name and logo of the organization', () => {
    brandPermission.set(true);
    resource.value.set({ ...activeOrganization, primaryColor: '#123456' });
    fixture.detectChanges();
    internals().startEdit();
    fixture.componentInstance.displayName.set(' Ingeniería ');
    fixture.componentInstance.logoUrl.set('https://cdn.example.com/logo.png');
    fixture.detectChanges();
    internals().save();
    fixture.detectChanges();

    expect(updateBranding).toHaveBeenCalledWith('org-1', {
      displayName: 'Ingeniería',
      logoUrl: 'https://cdn.example.com/logo.png',
      primaryColor: '#123456',
    });
    expect(resource.reload).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledOnce();
  });

  it('keeps what was typed when a save fails and the organization is read again', () => {
    brandPermission.set(true);
    fixture.detectChanges();
    updateBranding.mockReturnValueOnce(throwError(() => new Error('boom')));
    internals().startEdit();
    fixture.componentInstance.displayName.set('Ingeniería');
    internals().save();
    resource.value.set({ ...activeOrganization });
    fixture.detectChanges();

    expect(toast.error).toHaveBeenCalledOnce();
    expect(fixture.componentInstance.editing()).toBe(true);
    expect(fixture.componentInstance.displayName()).toBe('Ingeniería');
  });

  it('keeps only the part that failed when the other part of a save worked', () => {
    brandPermission.set(true);
    domainPermission.set(true);
    fixture.detectChanges();
    const service = TestBed.inject(PlatformOrganizationsService) as unknown as {
      updateAllowedEmailDomains: ReturnType<typeof vi.fn>;
    };
    service.updateAllowedEmailDomains.mockReturnValueOnce(throwError(() => new Error('boom')));
    internals().startEdit();
    fixture.componentInstance.displayName.set('Ingeniería');
    fixture.componentInstance.allowedDomainDraft.set('example.edu');
    internals().addAllowedDomain();
    internals().save();
    resource.value.set({ ...activeOrganization, displayName: 'Ingeniería' });
    fixture.detectChanges();

    expect(updateBranding).toHaveBeenCalledOnce();
    expect(fixture.componentInstance.editing()).toBe(true);
    expect(fixture.componentInstance.allowedEmailDomains()).toEqual(['example.com', 'example.edu']);

    internals().save();

    expect(updateBranding).toHaveBeenCalledOnce();
    expect(service.updateAllowedEmailDomains).toHaveBeenCalledTimes(2);
  });

  it('does not send an invalid logo URL', () => {
    brandPermission.set(true);
    fixture.detectChanges();
    internals().startEdit();
    fixture.componentInstance.logoUrl.set('javascript:alert(1)');
    internals().save();
    fixture.detectChanges();

    expect(updateBranding).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledOnce();
  });
});
