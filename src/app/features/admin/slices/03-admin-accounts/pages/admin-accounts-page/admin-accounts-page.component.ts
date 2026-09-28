import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericModal } from '@2026-p4-fe/ui';

import { AdminAccount, GrantAdminRoleRequest } from '../../data-access/admin-account.models';
import { AdminAccountsService } from '../../data-access/admin-accounts.service';
import { AdminAccountModalComponent } from '../../ui/admin-account-modal/admin-account-modal.component';
import { AdminAccountsTableComponent } from '../../ui/admin-accounts-table/admin-accounts-table.component';

/**
 * Main management page for administrator accounts (HU03, Slice 3).
 * Sourced from Tema 01 users service (/api/users).
 */
@Component({
  selector: 'app-admin-accounts-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericModal,
    AdminAccountsTableComponent,
    AdminAccountModalComponent,
  ],
  templateUrl: './admin-accounts-page.component.html',
  styleUrl: './admin-accounts-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAccountsPageComponent implements OnInit {
  readonly service = inject(AdminAccountsService);

  private readonly grantModalComponent = viewChild(AdminAccountModalComponent);

  readonly isGrantModalOpen = signal<boolean>(false);
  readonly isConfirmRevokeModalOpen = signal<boolean>(false);
  readonly pendingRevocationAccount = signal<AdminAccount | null>(null);

  readonly feedback = signal<{ message: string; tone: 'green' | 'red' } | null>(null);

  ngOnInit(): void {
    this.service.loadAdmins().subscribe({
      error: () => {
        // Fallback already populated in service
      },
    });
  }

  openGrantModal(): void {
    this.feedback.set(null);
    this.grantModalComponent()?.reset();
    this.isGrantModalOpen.set(true);
  }

  closeGrantModal(): void {
    this.grantModalComponent()?.reset();
    this.isGrantModalOpen.set(false);
  }

  onGrantSubmit(request: GrantAdminRoleRequest): void {
    this.service.grantAdminRole(request).subscribe({
      next: created => {
        this.grantModalComponent()?.reset();
        this.isGrantModalOpen.set(false);
        this.feedback.set({
          message: `Se asignó el rol de administrador a ${created.fullName} exitosamente.`,
          tone: 'green',
        });
      },
      error: (err: unknown) => {
        const errorMsg =
          err instanceof Error ? err.message : 'Error inesperado al otorgar rol de administrador.';
        this.grantModalComponent()?.setError(errorMsg);
      },
    });
  }

  onInitiateRevocation(account: AdminAccount): void {
    const check = this.service.canRevoke(account.id);
    if (!check.allowed) {
      this.feedback.set({
        message: check.reason ?? 'No está permitido revocar este administrador.',
        tone: 'red',
      });
      return;
    }

    this.pendingRevocationAccount.set(account);
    this.isConfirmRevokeModalOpen.set(true);
  }

  confirmRevocation(): void {
    const target = this.pendingRevocationAccount();
    if (!target) {
      return;
    }

    this.service.revokeAdminRole(target.id).subscribe({
      next: result => {
        this.isConfirmRevokeModalOpen.set(false);
        this.pendingRevocationAccount.set(null);
        this.feedback.set({
          message: result.message,
          tone: 'green',
        });
      },
      error: (err: unknown) => {
        this.isConfirmRevokeModalOpen.set(false);
        this.pendingRevocationAccount.set(null);
        const errorMsg = err instanceof Error ? err.message : 'Error al revocar administrador.';
        this.feedback.set({
          message: errorMsg,
          tone: 'red',
        });
      },
    });
  }

  cancelRevocation(): void {
    this.isConfirmRevokeModalOpen.set(false);
    this.pendingRevocationAccount.set(null);
  }
}
