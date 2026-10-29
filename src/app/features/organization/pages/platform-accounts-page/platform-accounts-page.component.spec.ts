import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Observable, of } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import {
  CreatedPlatformAccount,
  PermissionPack,
  PlatformAccount,
  PlatformAccountPage,
} from '../../data-access/access-admin.models';
import { AccessAdminService } from '../../data-access/access-admin.service';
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

const defaultPlatformPack: PermissionPack = {
  id: 'platform-default',
  key: 'platform-observer',
  name: 'Observador de plataforma',
  description: 'Solo consulta',
  kind: 'CUSTOM',
  holderKind: 'PLATFORM',
  organizationId: null,
  copiedFromPackId: null,
  permissions: ['platform.account.read'],
  defaultForRole: true,
};

describe('PlatformAccountsPageComponent', () => {
  let fixture: ComponentFixture<PlatformAccountsPageComponent>;
  let create: ReturnType<typeof vi.fn>;
  let suspend: ReturnType<typeof vi.fn>;
  let platformPacks: ReturnType<typeof signal<readonly PermissionPack[] | undefined>>;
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
    platformPacks = signal<readonly PermissionPack[] | undefined>([defaultPlatformPack]);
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
            page: vi.fn(() => resource),
            create,
            suspend,
            reactivate: vi.fn((): Observable<void> => of(undefined)),
          },
        },
        {
          provide: AccessAdminService,
          useValue: {
            packs: vi.fn(() => ({ value: platformPacks, error: signal<unknown>(null) })),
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

  it('renders platform accounts with status, permission navigation and pagination', () => {
    expect(root().textContent).toContain('operator@example.edu');
    expect(root().textContent).toContain('Activa');
    expect(root().querySelector('a[href="/platform/accounts/account-1/access"]')).not.toBeNull();
    expect(root().querySelector('generic-view-toggle')).not.toBeNull();
    expect(root().querySelector('generic-pagination')).not.toBeNull();
  });

  it('keeps the toast for a failed pack read, which the page does not show', () => {
    expect(TestBed.inject(AccessAdminService).packs).toHaveBeenCalledWith(expect.any(Function));
  });

  it('does not expose account creation controls without the account write permission', () => {
    expect(root().querySelector('form.invite-form')).toBeNull();
    expect(root().textContent).not.toContain('Suspender cuenta');
  });

  it('shows the role default pack as information in the platform account form', () => {
    canManage.set(true);
    fixture.detectChanges();

    expect(root().textContent).toContain('Pack inicial para nuevas cuentas');
    expect(root().textContent).toContain('Predeterminado');
    expect(root().textContent).toContain('Observador de plataforma');
  });

  it('hides the initial pack note when an older response has no default flag', () => {
    canManage.set(true);
    platformPacks.set([{ ...defaultPlatformPack, defaultForRole: undefined }]);
    fixture.detectChanges();

    expect(root().textContent).not.toContain('Pack inicial para nuevas cuentas');
    expect(root().textContent).not.toContain('Observador de plataforma');
  });

  it('creates a platform super admin and displays its one-time password', () => {
    canManage.set(true);
    fixture.detectChanges();
    fixture.componentInstance.firstNames.set(' Ada ');
    fixture.componentInstance.lastNames.set(' Lovelace ');
    fixture.componentInstance.email.set(' new@example.edu ');
    fixture.detectChanges();
    root()
      .querySelector('form.invite-form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(create).toHaveBeenCalledWith({
      firstNames: 'Ada',
      lastNames: 'Lovelace',
      email: 'new@example.edu',
    });
    expect(fixture.componentInstance.createdAccount()?.email).toBe('new@example.edu');
    // The emptied form must not greet the next account with validation errors.
    expect(fixture.componentInstance.formSubmitted()).toBe(false);
    expect(root().textContent).not.toContain('Ingresá');
    expect(root().textContent).toContain('One-time-secret-123!');
    expect(root().textContent).toContain('deberá cambiarla');
    expect(resource.reload).toHaveBeenCalledOnce();
    root()
      .querySelector('generic-button[action]')
      ?.dispatchEvent(new Event('click', { bubbles: true }));
    fixture.detectChanges();
    expect(root().textContent).not.toContain('One-time-secret-123!');
  });

  it('suspends an account and reloads the directory', () => {
    canManage.set(true);
    fixture.detectChanges();
    const action = Array.from(root().querySelectorAll('generic-button')).find(button =>
      button.textContent?.includes('Suspender cuenta'),
    );
    action?.dispatchEvent(new Event('click', { bubbles: true }));
    fixture.detectChanges();

    expect(suspend).not.toHaveBeenCalled();
    const confirm = Array.from(
      root().querySelectorAll<HTMLButtonElement>('generic-confirm-modal button'),
    ).find(button => button.textContent?.includes('Suspender cuenta'));
    confirm?.click();
    fixture.detectChanges();

    expect(suspend).toHaveBeenCalledWith('account-1');
    expect(resource.reload).toHaveBeenCalledOnce();
  });
});
