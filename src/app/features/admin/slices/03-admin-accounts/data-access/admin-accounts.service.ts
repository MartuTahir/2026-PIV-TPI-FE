import { computed, Injectable, signal } from '@angular/core';

import { AdminAccount, GrantAdminRoleRequest, RevocationResult } from './admin-account.models';

const INITIAL_ADMINS: AdminAccount[] = [
  {
    id: 'admin-001',
    username: '405361-Cerasulo',
    fullName: 'Regina Loreta Cerasulo',
    email: '405361@tecnicatura.frc.utn.edu.ar',
    role: 'ADMIN',
    active: true,
    assignedAt: '2026-09-15T09:00:00Z',
  },
  {
    id: 'admin-002',
    username: '111067-Paz',
    fullName: 'Luciano Brandon Paz',
    email: '111067@tecnicatura.frc.utn.edu.ar',
    role: 'ADMIN',
    active: true,
    assignedAt: '2026-09-16T14:30:00Z',
  },
  {
    id: 'admin-003',
    username: '412953-Cerquatti',
    fullName: 'Máximo Cerquatti',
    email: '412953@tecnicatura.frc.utn.edu.ar',
    role: 'ADMIN',
    active: true,
    assignedAt: '2026-09-17T11:15:00Z',
  },
];

/**
 * Service to manage Administrator Accounts and Role Safeguards (HU03 CA1-CA4, Slice 3).
 *
 * Implements strict client-side validation to prevent:
 * - 400 Bad Request: Self-revocation of the active logged-in administrator.
 * - 409 Conflict: Revocation of the last remaining active administrator.
 */
@Injectable({ providedIn: 'root' })
export class AdminAccountsService {
  /**
   * Current logged-in administrator ID.
   */
  readonly currentUserId = signal<string>('admin-001');

  /**
   * Internal signal of all administrator accounts.
   */
  readonly accounts = signal<AdminAccount[]>(INITIAL_ADMINS);

  /**
   * Signal filtered by active administrators.
   */
  readonly activeAdmins = computed(() => this.accounts().filter(account => account.active));

  /**
   * Count of currently active administrators.
   */
  readonly activeCount = computed(() => this.activeAdmins().length);

  /**
   * Grants the ADMIN role to a user.
   *
   * @param request user identification payload
   * @returns the created or updated AdminAccount
   */
  grantAdminRole(request: GrantAdminRoleRequest): AdminAccount {
    if (!request.userId?.trim()) {
      throw new Error('El ID de usuario es obligatorio.');
    }
    if (!request.username?.trim()) {
      throw new Error('El nombre de usuario es obligatorio.');
    }
    if (!request.email?.trim()) {
      throw new Error('El correo electrónico es obligatorio.');
    }

    const trimmedId = request.userId.trim();
    const existing = this.accounts().find(a => a.id === trimmedId);

    if (existing?.active) {
      throw new Error('El usuario ya posee el rol de administrador activo.');
    }

    if (existing) {
      const reactivated: AdminAccount = {
        ...existing,
        active: true,
        fullName: request.fullName?.trim() || existing.fullName,
        email: request.email.trim(),
        assignedAt: new Date().toISOString(),
      };
      this.accounts.update(list => list.map(a => (a.id === trimmedId ? reactivated : a)));
      return reactivated;
    }

    const newAdmin: AdminAccount = {
      id: trimmedId,
      username: request.username.trim(),
      fullName: request.fullName?.trim() || request.username.trim(),
      email: request.email.trim(),
      role: 'ADMIN',
      active: true,
      assignedAt: new Date().toISOString(),
    };

    this.accounts.update(list => [...list, newAdmin]);
    return newAdmin;
  }

  /**
   * Revokes the administrator role from a user.
   *
   * Enforces safeguards:
   * 1. Auto-revocation check (throws error on self-revocation).
   * 2. Last admin protection (throws error if remaining count would be zero).
   *
   * @param userId unique ID of the administrator to revoke
   * @returns RevocationResult with remaining count
   */
  revokeAdminRole(userId: string): RevocationResult {
    if (!userId?.trim()) {
      throw new Error('El ID de usuario a revocar es obligatorio.');
    }

    const targetId = userId.trim();

    // Safeguard 1: Prevent self-revocation (HTTP 400)
    if (targetId === this.currentUserId()) {
      throw new Error(
        'No es posible revocar tu propio rol de administrador. Solicita la baja a otro administrador.',
      );
    }

    const targetAccount = this.accounts().find(a => a.id === targetId && a.active);
    if (!targetAccount) {
      throw new Error('El administrador especificado no existe o ya se encuentra inactivo.');
    }

    // Safeguard 2: Prevent leaving the platform with zero administrators (HTTP 409)
    if (this.activeCount() <= 1) {
      throw new Error(
        'Operación rechazada: no es posible revocar al único administrador activo de la plataforma.',
      );
    }

    this.accounts.update(list => list.map(a => (a.id === targetId ? { ...a, active: false } : a)));

    const remaining = this.activeCount();

    return {
      revokedId: targetId,
      remainingAdminsCount: remaining,
      message: `Rol de administrador revocado correctamente. Administradores activos restantes: ${remaining}.`,
    };
  }

  /**
   * Evaluates if an administrator can be revoked by the current user.
   * Used by presentational components to disable action buttons.
   *
   * @param userId target administrator ID
   * @returns allowed flag and explanation reason if disabled
   */
  canRevoke(userId: string): { allowed: boolean; reason?: string } {
    if (userId === this.currentUserId()) {
      return {
        allowed: false,
        reason: 'No puedes revocar tu propio rol de administrador',
      };
    }

    if (this.activeCount() <= 1) {
      return {
        allowed: false,
        reason: 'No se puede revocar al único administrador activo',
      };
    }

    return { allowed: true };
  }
}
