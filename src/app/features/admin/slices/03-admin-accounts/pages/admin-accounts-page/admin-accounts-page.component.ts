import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericModal,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import {
  AdminAccount,
  GrantAdminRoleRequest,
  NonAdminRole,
} from '../../data-access/admin-account.models';
import {
  AdminAccountsService,
  describeRoleChangeError,
  revocationBlockReason,
  toAdminAccounts,
} from '../../data-access/admin-accounts.service';
import { AdminAccountModalComponent } from '../../ui/admin-account-modal/admin-account-modal.component';
import { AdminAccountsTableComponent } from '../../ui/admin-accounts-table/admin-accounts-table.component';
import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';

/** Roles an ADMIN can be moved to; users-service keeps no previous role to restore. */
export const NON_ADMIN_ROLE_OPTIONS: (GenericSelectOption & { value: NonAdminRole })[] = [
  { value: 'GESTOR', label: 'Gestor' },
  { value: 'PROFESSOR', label: 'Profesor' },
  { value: 'STUDENT', label: 'Alumno' },
];

/**
 * Administrator accounts page (HU03, Slice 03). Lists the ADMIN accounts of
 * the Tema 01 directory, grants the role to an existing account and revokes it
 * by moving the account to a role the admin picks. users-service rejects the
 * last ADMIN demotion; the self revocation is blocked here.
 */
@Component({
  selector: 'app-admin-accounts-page',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericModal,
    GenericSelect,
    GenericSpinner,
    AdminAccountsTableComponent,
    AdminAccountModalComponent,
  ],
  templateUrl: './admin-accounts-page.component.html',
  styleUrl: './admin-accounts-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAccountsPageComponent {
  private readonly service = inject(AdminAccountsService);
  private readonly grantModal = viewChild(AdminAccountModalComponent);

  readonly roleOptions = NON_ADMIN_ROLE_OPTIONS;

  readonly usersResource = this.service.usersResource();
  readonly currentUserId = this.service.currentUserId;

  readonly accounts = computed(() => toAdminAccounts(this.usersResource.value() ?? []));
  readonly activeCount = computed(
    () => this.accounts().filter(account => account.accountStatus === 'ACTIVE').length,
  );
  readonly loadError = computed(() =>
    this.usersResource.error()
      ? describeRoleChangeError(
          this.usersResource.error(),
          'No se pudo cargar el directorio de cuentas de Tema 01.',
        )
      : null,
  );

  readonly isGrantModalOpen = signal(false);
  readonly granting = signal(false);

  /** Account whose ADMIN role is being revoked; `null` keeps the confirmation closed. */
  readonly pendingRevocationAccount = signal<AdminAccount | null>(null);
  readonly newRole = signal<NonAdminRole | ''>('');
  readonly revoking = signal(false);

  readonly feedback = signal<{ message: string; tone: 'green' | 'red' } | null>(null);

  reload(): void {
    this.usersResource.reload();
  }

  openGrantModal(): void {
    this.feedback.set(null);
    this.grantModal()?.reset();
    this.isGrantModalOpen.set(true);
  }

  closeGrantModal(): void {
    if (this.granting()) {
      return;
    }
    this.grantModal()?.reset();
    this.isGrantModalOpen.set(false);
  }

  onGrantSubmit(request: GrantAdminRoleRequest): void {
    const userId = request.userId.trim();
    if (this.accounts().some(account => account.id === userId)) {
      this.grantModal()?.setError('Esa cuenta ya tiene el rol de administrador.');
      return;
    }
    this.granting.set(true);
    this.service.changeRole(userId, 'ADMIN').subscribe({
      next: () => {
        this.granting.set(false);
        this.grantModal()?.reset();
        this.isGrantModalOpen.set(false);
        this.feedback.set({
          message: `Se otorgó el rol de administrador a la cuenta ${userId}.`,
          tone: 'green',
        });
        this.reload();
      },
      error: (error: unknown) => {
        this.granting.set(false);
        this.grantModal()?.setError(
          describeRoleChangeError(error, 'No se pudo otorgar el rol de administrador.'),
        );
      },
    });
  }

  onInitiateRevocation(account: AdminAccount): void {
    const reason = revocationBlockReason(account.id, this.currentUserId(), this.activeCount());
    if (reason) {
      this.feedback.set({ message: reason, tone: 'red' });
      return;
    }
    this.feedback.set(null);
    this.newRole.set('');
    this.pendingRevocationAccount.set(account);
  }

  onNewRoleChange(value: string): void {
    const option = this.roleOptions.find(candidate => candidate.value === value);
    this.newRole.set(option?.value ?? '');
  }

  confirmRevocation(): void {
    const target = this.pendingRevocationAccount();
    const role = this.newRole();
    if (!target || role === '') {
      return;
    }
    this.revoking.set(true);
    this.service.changeRole(target.id, role).subscribe({
      next: () => {
        this.revoking.set(false);
        this.pendingRevocationAccount.set(null);
        const roleLabel = this.roleOptions.find(option => option.value === role)?.label ?? role;
        this.feedback.set({
          message: `Se quitó el rol de administrador a ${target.fullName}: ahora tiene el rol ${roleLabel}.`,
          tone: 'green',
        });
        this.reload();
      },
      error: (error: unknown) => {
        this.revoking.set(false);
        this.pendingRevocationAccount.set(null);
        this.feedback.set({
          message: describeRoleChangeError(error, 'No se pudo revocar el rol de administrador.'),
          tone: 'red',
        });
      },
    });
  }

  cancelRevocation(): void {
    if (this.revoking()) {
      return;
    }
    this.pendingRevocationAccount.set(null);
  }
}
