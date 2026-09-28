import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import { AdminAccount } from '../../data-access/admin-account.models';

/**
 * Presentational table displaying administrator accounts.
 *
 * Enforces visual safeguards:
 * - Disables revocation button for the current logged-in user (HTTP 400 safeguard).
 * - Disables revocation button when only 1 active admin remains (HTTP 409 safeguard).
 */
@Component({
  selector: 'app-admin-accounts-table',
  standalone: true,
  imports: [GenericBadge, GenericButton, DatePipe],
  templateUrl: './admin-accounts-table.component.html',
  styleUrl: './admin-accounts-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAccountsTableComponent {
  /**
   * List of administrator accounts to display.
   */
  readonly accounts = input.required<AdminAccount[]>();

  /**
   * Current logged-in administrator ID.
   */
  readonly currentUserId = input.required<string>();

  /**
   * Count of currently active administrators.
   */
  readonly activeCount = input.required<number>();

  /**
   * Emitted when user initiates revocation for an administrator.
   */
  readonly revoke = output<AdminAccount>();

  isSelf(account: AdminAccount): boolean {
    return account.id === this.currentUserId();
  }

  canRevoke(account: AdminAccount): boolean {
    if (account.accountStatus !== 'ACTIVE') {
      return false;
    }
    if (this.isSelf(account)) {
      return false;
    }
    return this.activeCount() > 1;
  }

  getRevokeTooltip(account: AdminAccount): string {
    if (account.accountStatus !== 'ACTIVE') {
      return 'El usuario ya se encuentra inactivo';
    }
    if (this.isSelf(account)) {
      return 'No puedes revocar tu propio rol de administrador';
    }
    if (this.activeCount() <= 1) {
      return 'Debe quedar al menos un administrador activo en el sistema';
    }
    return 'Revocar rol de administrador';
  }

  onRevokeClick(account: AdminAccount): void {
    if (this.canRevoke(account)) {
      this.revoke.emit(account);
    }
  }
}
