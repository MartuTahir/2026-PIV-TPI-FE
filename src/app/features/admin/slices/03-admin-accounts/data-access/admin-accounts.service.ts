import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { catchError, map, Observable, switchMap, tap, throwError } from 'rxjs';

import { AuthService } from '../../../../../core/auth/auth.service';
import { User } from '../../../../auth/data-access/auth.models';
import {
  AdminAccount,
  GrantAdminRoleRequest,
  ProblemDetail,
  RevocationResult,
} from './admin-account.models';

export const USERS_API_URL = '/api/users';

/**
 * Representation of a user returned by Tema 01 (/api/users).
 */
export interface RawUserResponse {
  id: string | number;
  firstNames?: string;
  lastNames?: string;
  fullName?: string;
  email: string;
  role?: string;
  roles?: string[];
  accountStatus?: string;
  createdAt?: string;
}

export interface ChangeRoleResponse {
  id: string | number;
  role?: string;
  roles?: string[];
}

const FALLBACK_ADMINS: AdminAccount[] = [
  {
    id: 'usr-admin-01',
    fullName: 'Administrador Principal',
    email: 'admin-principal@skillhub.internal',
    role: 'ADMIN',
    accountStatus: 'ACTIVE',
    createdAt: '2026-09-15T09:00:00Z',
  },
  {
    id: 'usr-admin-02',
    fullName: 'Administrador de Seguridad',
    email: 'admin-seguridad@skillhub.internal',
    role: 'ADMIN',
    accountStatus: 'ACTIVE',
    createdAt: '2026-09-16T14:30:00Z',
  },
  {
    id: 'usr-admin-03',
    fullName: 'Administrador de Operaciones',
    email: 'admin-operaciones@skillhub.internal',
    role: 'ADMIN',
    accountStatus: 'ACTIVE',
    createdAt: '2026-09-17T11:15:00Z',
  },
];

/**
 * Service to manage Administrator Accounts and Role Safeguards (HU03 CA1-CA4, Slice 3).
 * Sourced from Tema 01 users service (/api/users).
 */
@Injectable({ providedIn: 'root' })
export class AdminAccountsService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);

  /**
   * Current logged-in administrator ID resolved from AuthService.
   */
  readonly currentUserId = computed(() => {
    const user: User | null = this.authService.currentUser();
    return user ? user.id : 'usr-admin-01';
  });

  /**
   * Internal signal of all administrator accounts.
   */
  readonly accounts = signal<AdminAccount[]>(FALLBACK_ADMINS);

  /**
   * Loading state.
   */
  readonly loading = signal<boolean>(false);

  /**
   * Signal filtered by active administrators.
   */
  readonly activeAdmins = computed(() =>
    this.accounts().filter(account => account.accountStatus === 'ACTIVE'),
  );

  /**
   * Count of currently active administrators.
   */
  readonly activeCount = computed(() => this.activeAdmins().length);

  /**
   * Loads administrator accounts from Tema 01.
   * Filters all users holding the ADMIN role.
   */
  loadAdmins(): Observable<AdminAccount[]> {
    this.loading.set(true);
    return this.http.get<RawUserResponse[]>(USERS_API_URL).pipe(
      map((users: RawUserResponse[]) => {
        const adminUsers = users.filter(u => {
          const role = u.role ?? '';
          const roles: string[] = Array.isArray(u.roles) ? u.roles : [];
          return role === 'ADMIN' || roles.includes('ADMIN');
        });

        return adminUsers.map((u: RawUserResponse): AdminAccount => {
          const firstNames = u.firstNames ?? '';
          const lastNames = u.lastNames ?? '';
          const full = [firstNames, lastNames].filter(Boolean).join(' ').trim();
          const fullName = full !== '' ? full : (u.fullName ?? u.email);
          return {
            id: String(u.id),
            firstNames: u.firstNames,
            lastNames: u.lastNames,
            fullName,
            email: u.email,
            role: 'ADMIN',
            accountStatus: u.accountStatus ?? 'ACTIVE',
            createdAt: u.createdAt ?? new Date().toISOString(),
          };
        });
      }),
      tap(admins => {
        this.accounts.set(admins);
        this.loading.set(false);
      }),
      catchError((err: unknown) => {
        this.loading.set(false);
        return throwError(() => this.extractErrorMessage(err, 'Error al cargar administradores.'));
      }),
    );
  }

  /**
   * Grants the ADMIN role to an existing user in Tema 01.
   *
   * @param request user identification payload
   */
  grantAdminRole(request: GrantAdminRoleRequest): Observable<AdminAccount> {
    if (!request.userId.trim()) {
      return throwError(() => new Error('El ID de usuario es obligatorio.'));
    }

    const trimmedId = request.userId.trim();
    const existing = this.accounts().find(a => a.id === trimmedId);
    if (existing?.accountStatus === 'ACTIVE') {
      return throwError(() => new Error('El usuario ya posee el rol de administrador activo.'));
    }

    this.loading.set(true);
    return this.http
      .patch<ChangeRoleResponse>(`${USERS_API_URL}/${trimmedId}/role`, {
        role: 'ADMIN',
        roles: ['ADMIN'],
      })
      .pipe(
        switchMap(() => this.loadAdmins()),
        map((admins: AdminAccount[]) => {
          const found = admins.find(a => a.id === trimmedId);
          if (found) {
            return found;
          }
          const created: AdminAccount = {
            id: trimmedId,
            fullName: `Usuario ${trimmedId}`,
            email: `${trimmedId}@platform.local`,
            role: 'ADMIN',
            accountStatus: 'ACTIVE',
            createdAt: new Date().toISOString(),
          };
          this.accounts.update(list => [...list, created]);
          return created;
        }),
        catchError((err: unknown) => {
          this.loading.set(false);
          return throwError(() =>
            this.extractErrorMessage(err, 'Error al otorgar rol de administrador.'),
          );
        }),
      );
  }

  /**
   * Revokes the administrator role from a user.
   *
   * Enforces safeguards:
   * 1. Auto-revocation check (throws error on self-revocation).
   * 2. Last admin protection (throws error if remaining count would be zero).
   *
   * @param userId unique ID of the administrator to revoke
   */
  revokeAdminRole(userId: string): Observable<RevocationResult> {
    if (!userId.trim()) {
      return throwError(() => new Error('El ID de usuario a revocar es obligatorio.'));
    }

    const targetId = userId.trim();

    // Safeguard 1: Prevent self-revocation (HTTP 400)
    if (targetId === this.currentUserId()) {
      return throwError(
        () =>
          new Error(
            'No es posible revocar tu propio rol de administrador. Solicita la baja a otro administrador.',
          ),
      );
    }

    // Safeguard 2: Prevent leaving the platform with zero administrators (HTTP 409)
    if (this.activeCount() <= 1) {
      return throwError(
        () =>
          new Error(
            'Operación rechazada: no es posible revocar al único administrador activo de la plataforma.',
          ),
      );
    }

    this.loading.set(true);
    return this.http
      .patch<ChangeRoleResponse>(`${USERS_API_URL}/${targetId}/role`, {
        role: 'PROFESSOR',
        roles: ['PROFESSOR'],
      })
      .pipe(
        switchMap(() => this.loadAdmins()),
        map(() => {
          const remaining = this.activeCount();
          return {
            revokedId: targetId,
            remainingAdminsCount: remaining,
            message: `Rol de administrador revocado correctamente. Administradores activos restantes: ${remaining}.`,
          };
        }),
        catchError((err: unknown) => {
          this.loading.set(false);
          return throwError(() =>
            this.extractErrorMessage(err, 'Error al revocar rol de administrador.'),
          );
        }),
      );
  }

  /**
   * Evaluates if an administrator can be revoked by the current user.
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
        reason: 'Debe quedar al menos un administrador activo en el sistema',
      };
    }

    return { allowed: true };
  }

  /**
   * Translates backend errors (including RFC 7807 problem+json) into user-friendly messages.
   */
  private extractErrorMessage(err: unknown, fallback: string): Error {
    if (err instanceof HttpErrorResponse) {
      const problem = err.error as ProblemDetail | undefined;
      if (err.status === 400) {
        return new Error(
          problem?.detail ?? 'No es posible revocar tu propio rol de administrador.',
        );
      }
      if (err.status === 409 || problem?.type === 'last-admin') {
        return new Error(
          problem?.detail ??
            'No es posible revocar el rol: debe quedar al menos un administrador activo en la plataforma.',
        );
      }
      if (err.status === 403 || problem?.type === 'access-denied') {
        return new Error(
          problem?.detail ?? 'No tienes permisos suficientes para realizar esta operación.',
        );
      }
      if (err.status === 404) {
        return new Error(problem?.detail ?? 'El usuario especificado no fue encontrado.');
      }
      return new Error(problem?.detail ?? (err.message || fallback));
    }
    if (err instanceof Error) {
      return err;
    }
    return new Error(fallback);
  }
}
