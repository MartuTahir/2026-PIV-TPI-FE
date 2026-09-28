import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { PlatformRole, UserListItem } from '../../data-access/admin-account.models';
import { AdminAccountsService } from '../../data-access/admin-accounts.service';
import { AdminAccountsPageComponent } from './admin-accounts-page.component';

interface FakeResource<T> {
  value: () => T | undefined;
  isLoading: () => boolean;
  error: () => unknown;
  reload: () => boolean;
  reloadCalls: number;
}

const ADMIN_A: UserListItem = {
  id: 'a1',
  firstNames: 'Ana',
  lastNames: 'Admin',
  email: 'ana@example.com',
  role: 'ADMIN',
  accountStatus: 'ACTIVE',
  createdAt: '2026-09-15T09:00:00Z',
};
const ADMIN_B: UserListItem = {
  ...ADMIN_A,
  id: 'a2',
  firstNames: 'Beto',
  email: 'beto@example.com',
};
const PROFESSOR: UserListItem = { ...ADMIN_A, id: 'p1', firstNames: 'Pablo', role: 'PROFESSOR' };

const LAST_ADMIN = new HttpErrorResponse({
  status: 409,
  error: { type: 'https://tpi.utn.frc/errors/last-admin', status: 409 },
});

describe('AdminAccountsPageComponent', () => {
  let fixture: ComponentFixture<AdminAccountsPageComponent>;
  let resource: FakeResource<UserListItem[]>;
  let changeRoleCalls: { userId: string; role: PlatformRole }[];
  let changeRoleResult: Observable<void>;

  async function createFixture(
    state: { value?: UserListItem[]; isLoading?: boolean; error?: unknown },
    currentUserId: string | null = 'a1',
  ): Promise<void> {
    resource = {
      value: (): UserListItem[] | undefined => state.value,
      isLoading: (): boolean => state.isLoading ?? false,
      error: (): unknown => state.error,
      reload: (): boolean => {
        resource.reloadCalls++;
        return true;
      },
      reloadCalls: 0,
    };
    await TestBed.configureTestingModule({
      imports: [AdminAccountsPageComponent],
      providers: [
        {
          provide: AdminAccountsService,
          useValue: {
            currentUserId: signal(currentUserId),
            usersResource: (): HttpResourceRef<UserListItem[] | undefined> =>
              resource as unknown as HttpResourceRef<UserListItem[] | undefined>,
            changeRole: (userId: string, role: PlatformRole): Observable<void> => {
              changeRoleCalls.push({ userId, role });
              return changeRoleResult;
            },
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminAccountsPageComponent);
    fixture.detectChanges();
  }

  beforeEach(() => {
    changeRoleCalls = [];
    changeRoleResult = of(undefined);
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('lists only the ADMIN accounts of the directory', async () => {
    await createFixture({ value: [ADMIN_A, ADMIN_B, PROFESSOR] });

    expect(fixture.componentInstance.accounts().map(account => account.id)).toEqual(['a1', 'a2']);
    expect(fixture.componentInstance.activeCount()).toBe(2);
    expect(text()).not.toContain('Pablo');
  });

  it('shows a spinner on the first load', async () => {
    await createFixture({ isLoading: true });

    expect((fixture.nativeElement as HTMLElement).querySelector('generic-spinner')).not.toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-admin-accounts-table'),
    ).toBeNull();
  });

  it('shows the load error instead of invented accounts, and retries', async () => {
    await createFixture({ error: new HttpErrorResponse({ status: 503 }) });

    expect(text()).toContain('No se pudo cargar el directorio de cuentas de Tema 01.');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-admin-accounts-table'),
    ).toBeNull();
    fixture.componentInstance.reload();
    expect(resource.reloadCalls).toBe(1);
  });

  it('warns when a single active admin remains', async () => {
    await createFixture({ value: [ADMIN_A] });

    expect(text()).toContain('Salvaguarda activa: último administrador');
  });

  it('grants ADMIN to an existing account and reloads the directory', async () => {
    await createFixture({ value: [ADMIN_A] });
    fixture.componentInstance.openGrantModal();

    fixture.componentInstance.onGrantSubmit({ userId: ' p1 ' });

    expect(changeRoleCalls).toEqual([{ userId: 'p1', role: 'ADMIN' }]);
    expect(resource.reloadCalls).toBe(1);
    expect(fixture.componentInstance.isGrantModalOpen()).toBe(false);
    expect(fixture.componentInstance.feedback()?.message).toBe(
      'Se otorgó el rol de administrador a la cuenta p1.',
    );
  });

  it('does not call users-service to grant ADMIN to an account that already has it', async () => {
    await createFixture({ value: [ADMIN_A] });
    fixture.componentInstance.openGrantModal();
    fixture.detectChanges();

    fixture.componentInstance.onGrantSubmit({ userId: 'a1' });
    fixture.detectChanges();

    expect(changeRoleCalls).toEqual([]);
    expect(text()).toContain('Esa cuenta ya tiene el rol de administrador.');
  });

  it('keeps the grant modal open with the translated error when the grant fails', async () => {
    await createFixture({ value: [ADMIN_A] });
    fixture.componentInstance.openGrantModal();
    fixture.detectChanges();
    changeRoleResult = throwError(
      () =>
        new HttpErrorResponse({
          status: 403,
          error: { type: 'https://tpi.utn.frc/errors/access-denied', status: 403 },
        }),
    );

    fixture.componentInstance.onGrantSubmit({ userId: 'zz' });
    fixture.detectChanges();

    expect(fixture.componentInstance.isGrantModalOpen()).toBe(true);
    expect(fixture.componentInstance.granting()).toBe(false);
    expect(text()).toContain('No tenés permisos sobre esa cuenta, o la cuenta no existe.');
  });

  it('refuses to start the self revocation', async () => {
    await createFixture({ value: [ADMIN_A, ADMIN_B] });

    fixture.componentInstance.onInitiateRevocation(fixture.componentInstance.accounts()[0]);

    expect(fixture.componentInstance.pendingRevocationAccount()).toBeNull();
    expect(fixture.componentInstance.feedback()?.message).toBe(
      'No podés revocar tu propio rol de administrador.',
    );
  });

  it('refuses every revocation while the account in session is unknown', async () => {
    await createFixture({ value: [ADMIN_A, ADMIN_B] }, null);

    fixture.componentInstance.onInitiateRevocation(fixture.componentInstance.accounts()[1]);

    expect(fixture.componentInstance.pendingRevocationAccount()).toBeNull();
  });

  it('needs the admin to pick the new role before revoking', async () => {
    await createFixture({ value: [ADMIN_A, ADMIN_B] });
    fixture.componentInstance.onInitiateRevocation(fixture.componentInstance.accounts()[1]);
    fixture.detectChanges();

    fixture.componentInstance.confirmRevocation();

    expect(changeRoleCalls).toEqual([]);
    expect(text()).toContain('Nuevo rol de la cuenta');
  });

  it('revokes by moving the account to the chosen role and reloads the directory', async () => {
    await createFixture({ value: [ADMIN_A, ADMIN_B] });
    fixture.componentInstance.onInitiateRevocation(fixture.componentInstance.accounts()[1]);
    fixture.componentInstance.onNewRoleChange('GESTOR');

    fixture.componentInstance.confirmRevocation();

    expect(changeRoleCalls).toEqual([{ userId: 'a2', role: 'GESTOR' }]);
    expect(resource.reloadCalls).toBe(1);
    expect(fixture.componentInstance.pendingRevocationAccount()).toBeNull();
    expect(fixture.componentInstance.feedback()?.message).toBe(
      'Se quitó el rol de administrador a Beto Admin: ahora tiene el rol Gestor.',
    );
  });

  it('ignores a role outside the non-admin options', async () => {
    await createFixture({ value: [ADMIN_A, ADMIN_B] });

    fixture.componentInstance.onNewRoleChange('ADMIN');

    expect(fixture.componentInstance.newRole()).toBe('');
  });

  it('shows the last-admin rejection of users-service', async () => {
    await createFixture({ value: [ADMIN_A, ADMIN_B] });
    fixture.componentInstance.onInitiateRevocation(fixture.componentInstance.accounts()[1]);
    fixture.componentInstance.onNewRoleChange('PROFESSOR');
    changeRoleResult = throwError(() => LAST_ADMIN);

    fixture.componentInstance.confirmRevocation();

    expect(fixture.componentInstance.feedback()).toEqual({
      message: 'Debe quedar al menos un administrador activo en la plataforma.',
      tone: 'red',
    });
    expect(resource.reloadCalls).toBe(0);
  });
});
