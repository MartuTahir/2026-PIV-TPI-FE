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
  PermissionPack,
  PlatformAccount,
  PlatformAccountInvitation,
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

const samplePack: PermissionPack = {
  id: 'pack-1',
  key: 'PLATFORM_SUPPORT',
  name: 'Soporte',
  description: null,
  kind: 'CUSTOM',
  holderKind: 'PLATFORM',
  organizationId: null,
  copiedFromPackId: null,
  permissions: ['platform.organization.read'],
};

const sampleInvitation: PlatformAccountInvitation = {
  id: 'invitation-1',
  email: 'pending@example.edu',
  state: 'ISSUED',
  packIds: [],
  expiresAt: '2026-10-08T00:00:00Z',
  createdAt: '2026-10-01T00:00:00Z',
};

interface Internals {
  openInvite: () => void;
  invite: () => void;
  togglePack: (pack: PermissionPack, checked: boolean) => void;
  resendInvitation: (invitation: PlatformAccountInvitation) => void;
  revokeInvitation: (invitation: PlatformAccountInvitation) => void;
  runMenu: (account: PlatformAccount, item: { id: string; label: string }) => void;
  confirmSuspend: () => void;
}

describe('PlatformAccountsPageComponent', () => {
  let fixture: ComponentFixture<PlatformAccountsPageComponent>;
  let invite: ReturnType<typeof vi.fn>;
  let resendInvitation: ReturnType<typeof vi.fn>;
  let revokeInvitation: ReturnType<typeof vi.fn>;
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
  const invitationsResource = {
    value: signal<readonly PlatformAccountInvitation[] | undefined>([]),
    error: signal<unknown>(null),
    hasValue: signal(true),
    isLoading: signal(false),
    reload: vi.fn(),
  };
  const catalogueResource = {
    value: signal<
      | readonly {
          code: string;
          label: string;
          description: string;
          scope: string;
          service: string;
        }[]
      | undefined
    >([
      {
        code: 'platform.organization.read',
        label: 'Ver organizaciones',
        description: '',
        scope: 'platform',
        service: 'users',
      },
    ]),
    error: signal<unknown>(null),
    hasValue: signal(true),
    isLoading: signal(false),
    reload: vi.fn(),
  };
  const packsResource = {
    value: signal<readonly PermissionPack[] | undefined>([samplePack]),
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
    invitationsResource.value.set([]);
    invitationsResource.reload.mockClear();
    packsResource.value.set([samplePack]);
    toast.success.mockClear();
    toast.error.mockClear();
    invite = vi.fn(
      (body: {
        email: string;
        packIds: readonly string[];
      }): Observable<PlatformAccountInvitation> =>
        of({ ...sampleInvitation, email: body.email, packIds: body.packIds }),
    );
    resendInvitation = vi.fn((): Observable<void> => of(undefined));
    revokeInvitation = vi.fn((): Observable<void> => of(undefined));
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
            invitations: vi.fn(() => invitationsResource),
            invite,
            resendInvitation,
            revokeInvitation,
            suspend,
            reactivate: vi.fn((): Observable<void> => of(undefined)),
          },
        },
        {
          provide: AccessAdminService,
          useValue: {
            packs: vi.fn(() => packsResource),
            catalogue: vi.fn(() => catalogueResource),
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

  it('does not expose the invitation controls without the account write permission', () => {
    expect(root().querySelector('.toolbar-new')).toBeNull();
    expect(root().textContent).not.toContain('Invitar cuenta');
  });

  it('offers the invitation to those who can manage accounts', () => {
    canManage.set(true);
    fixture.detectChanges();

    expect(root().querySelector('.toolbar-new')).not.toBeNull();
  });

  it('asks only for the email and the packs, never for a name or a password', () => {
    canManage.set(true);
    fixture.detectChanges();
    internals().openInvite();
    fixture.detectChanges();

    const form = root().ownerDocument.querySelector('#invite-account-form');
    expect(form?.querySelectorAll('generic-input')).toHaveLength(1);
    expect(form?.querySelector('input[type="email"]')).not.toBeNull();
    expect(form?.textContent).toContain('Soporte');
    expect(root().ownerDocument.body.textContent).not.toContain('Apellido');
  });

  it('explains what each pack includes in a collapsible, with the catalogue names', () => {
    canManage.set(true);
    fixture.detectChanges();
    internals().openInvite();
    fixture.detectChanges();

    const form = root().ownerDocument.querySelector('#invite-account-form');
    const disclosure = form?.querySelector('generic-disclosure');
    expect(disclosure).not.toBeNull();
    expect(disclosure?.textContent).toContain('Qué permisos incluye');
    expect(disclosure?.textContent).toContain('Ver organizaciones');
  });

  it('invites by email with the packs picked and tells the operator', () => {
    canManage.set(true);
    fixture.detectChanges();
    internals().openInvite();
    fixture.componentInstance.email.set(' new@example.edu ');
    internals().togglePack(samplePack, true);
    fixture.detectChanges();
    internals().invite();
    fixture.detectChanges();

    expect(invite).toHaveBeenCalledWith({ email: 'new@example.edu', packIds: ['pack-1'] });
    expect(fixture.componentInstance.inviteOpen()).toBe(false);
    expect(toast.success).toHaveBeenCalledOnce();
    expect(invitationsResource.reload).toHaveBeenCalledOnce();
  });

  it('sends the invitation when the button of the drawer is pressed', () => {
    canManage.set(true);
    fixture.detectChanges();
    internals().openInvite();
    fixture.componentInstance.email.set('new@example.edu');
    fixture.detectChanges();

    const buttons = root().ownerDocument.querySelectorAll<HTMLElement>('.actions button');
    buttons[buttons.length - 1].click();

    expect(invite).toHaveBeenCalledWith({ email: 'new@example.edu', packIds: [] });
  });

  it('does not invite with an invalid email', () => {
    canManage.set(true);
    fixture.detectChanges();
    internals().openInvite();
    fixture.componentInstance.email.set('not-an-email');
    internals().invite();

    expect(invite).not.toHaveBeenCalled();
    expect(fixture.componentInstance.formSubmitted()).toBe(true);
  });

  it('starts every invitation without packs picked', () => {
    canManage.set(true);
    fixture.detectChanges();
    internals().openInvite();
    internals().togglePack(samplePack, true);
    internals().openInvite();

    expect(fixture.componentInstance.selectedPackIds()).toEqual([]);
  });

  it('lists the pending invitations and resends or revokes them', () => {
    canManage.set(true);
    invitationsResource.value.set([sampleInvitation]);
    fixture.detectChanges();

    expect(root().textContent).toContain('pending@example.edu');

    internals().resendInvitation(sampleInvitation);
    expect(resendInvitation).toHaveBeenCalledWith('invitation-1');
    internals().revokeInvitation(sampleInvitation);
    expect(revokeInvitation).toHaveBeenCalledWith('invitation-1');
    expect(invitationsResource.reload).toHaveBeenCalledTimes(2);
  });

  it('hides the pending invitation actions from those who cannot manage accounts', () => {
    invitationsResource.value.set([sampleInvitation]);
    fixture.detectChanges();

    expect(root().textContent).toContain('pending@example.edu');
    expect(root().querySelector('.invitation-actions')).toBeNull();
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
