import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Observable, of } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { UserCapabilitiesService } from '../../../../core/services/user-capabilities.service';
import {
  CreatedPlatformAccount,
  PlatformAccount,
  PlatformAccountPage,
} from '../../data-access/access-admin.models';
import { PlatformAccountsService } from '../../data-access/platform-accounts.service';
import { PlatformAccountsPageComponent } from './platform-accounts-page.component';

const sampleAccount: PlatformAccount = {
  id: 'account-1',
  email: 'operator@example.edu',
  role: 'ADMIN',
  status: 'ACTIVE',
  organizationId: null,
  createdAt: '2026-10-01T00:00:00Z',
};

const samplePage: PlatformAccountPage = {
  items: [sampleAccount],
  page: 0,
  size: 20,
  totalElements: 1,
  totalPages: 1,
};

interface Internals {
  openCreate: () => void;
  createAccount: () => void;
  runMenu: (account: PlatformAccount, item: { id: string; label: string }) => void;
  confirmSuspend: () => void;
}

describe('PlatformAccountsPageComponent', () => {
  let fixture: ComponentFixture<PlatformAccountsPageComponent>;
  let create: ReturnType<typeof vi.fn>;
  let suspend: ReturnType<typeof vi.fn>;
  const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
  const canRead = signal(true);
  const canManage = signal(false);
  const canReadAccess = signal(true);
  const resource = {
    value: signal<PlatformAccountPage | undefined>(samplePage),
    error: signal<unknown>(null),
    hasValue: signal(true),
    isLoading: signal(false),
    reload: vi.fn(),
  };

  beforeEach(() => {
    canRead.set(true);
    canManage.set(false);
    canReadAccess.set(true);
    resource.value.set(samplePage);
    resource.error.set(null);
    resource.hasValue.set(true);
    resource.isLoading.set(false);
    resource.reload.mockClear();
    toast.success.mockClear();
    toast.error.mockClear();
    create = vi.fn(
      (_: {
        firstNames: string;
        lastNames: string;
        email: string;
      }): Observable<CreatedPlatformAccount> =>
        of({
          id: 'account-2',
          email: 'new@example.edu',
          temporaryPassword: 'One-time-secret-123!',
          mustChangePassword: true,
        }),
    );
    suspend = vi.fn((): Observable<void> => of(undefined));
    TestBed.configureTestingModule({
      imports: [PlatformAccountsPageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: ToastService, useValue: toast },
        { provide: UserCapabilitiesService, useValue: { state: (): 'ready' => 'ready' } },
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string): boolean =>
              capability === 'readPlatformAccounts'
                ? canRead()
                : capability === 'managePlatformAccounts'
                  ? canManage()
                  : capability === 'readPlatformAccess' && canReadAccess(),
          },
        },
        {
          provide: PlatformAccountsService,
          useValue: {
            all: vi.fn(() => resource),
            create,
            suspend,
            reactivate: vi.fn((): Observable<void> => of(undefined)),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(PlatformAccountsPageComponent);
    fixture.detectChanges();
  });

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function internals(): Internals {
    return fixture.componentInstance as unknown as Internals;
  }

  it('renders platform accounts with status and an actions menu', () => {
    expect(root().textContent).toContain('operator@example.edu');
    expect(root().textContent).toContain('Activa');
    expect(root().querySelector('generic-dropdown')).not.toBeNull();
  });

  it('warns when the directory has more accounts than were read', () => {
    resource.value.set({ ...samplePage, totalPages: 60, totalElements: 6000 });
    fixture.detectChanges();

    expect(root().textContent).toContain('Lista incompleta');
  });

  it('does not warn when every account was read', () => {
    expect(root().textContent).not.toContain('Lista incompleta');
  });

  it('does not expose account creation controls without the account write permission', () => {
    expect(root().querySelector('.toolbar-new')).toBeNull();
    expect(root().textContent).not.toContain('Crear cuenta');
  });

  it('offers account creation to those who can manage accounts', () => {
    canManage.set(true);
    fixture.detectChanges();

    expect(root().querySelector('.toolbar-new')).not.toBeNull();
  });

  it('creates a platform super admin and displays its one-time password', () => {
    canManage.set(true);
    fixture.detectChanges();
    internals().openCreate();
    fixture.componentInstance.firstNames.set(' Ada ');
    fixture.componentInstance.lastNames.set(' Lovelace ');
    fixture.componentInstance.email.set(' new@example.edu ');
    fixture.detectChanges();
    internals().createAccount();
    fixture.detectChanges();

    expect(create).toHaveBeenCalledWith({
      firstNames: 'Ada',
      lastNames: 'Lovelace',
      email: 'new@example.edu',
    });
    expect(fixture.componentInstance.createdAccount()?.email).toBe('new@example.edu');
    // The emptied form must not greet the next account with validation errors.
    expect(fixture.componentInstance.formSubmitted()).toBe(false);
    expect(fixture.componentInstance.firstNames()).toBe('');
    expect(toast.success).toHaveBeenCalledOnce();
    expect(resource.reload).toHaveBeenCalledOnce();
  });

  it('does not create an account with an invalid email', () => {
    canManage.set(true);
    fixture.detectChanges();
    internals().openCreate();
    fixture.componentInstance.firstNames.set('Ada');
    fixture.componentInstance.lastNames.set('Lovelace');
    fixture.componentInstance.email.set('not-an-email');
    internals().createAccount();

    expect(create).not.toHaveBeenCalled();
    expect(fixture.componentInstance.formSubmitted()).toBe(true);
  });

  it('asks before suspending an account and reloads the directory afterwards', () => {
    canManage.set(true);
    fixture.detectChanges();

    internals().runMenu(sampleAccount, { id: 'status', label: 'Suspender cuenta' });
    fixture.detectChanges();

    expect(fixture.componentInstance.suspendConfirmationOpen()).toBe(true);
    expect(suspend).not.toHaveBeenCalled();

    internals().confirmSuspend();
    fixture.detectChanges();

    expect(suspend).toHaveBeenCalledWith('account-1');
    expect(toast.success).toHaveBeenCalledOnce();
    expect(resource.reload).toHaveBeenCalledOnce();
  });
});
