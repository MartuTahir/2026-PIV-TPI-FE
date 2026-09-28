import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import { AdminAccount } from '../../data-access/admin-account.models';
import { revocationBlockReason } from '../../data-access/admin-accounts.service';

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
   * Id of the account in session; `null` while unknown, which blocks every revocation.
   */
  readonly currentUserId = input.required<string | null>();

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
    return account.accountStatus === 'ACTIVE' && this.blockReason(account) === null;
  }

  getRevokeTooltip(account: AdminAccount): string {
    if (account.accountStatus !== 'ACTIVE') {
      return 'La cuenta no está activa';
    }
    return this.blockReason(account) ?? 'Revocar rol de administrador';
  }

  private blockReason(account: AdminAccount): string | null {
    return revocationBlockReason(account.id, this.currentUserId(), this.activeCount());
  }

  onRevokeClick(account: AdminAccount): void {
    if (this.canRevoke(account)) {
      this.revoke.emit(account);
    }
  }
}
