import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { AuthService } from '../../../../../core/auth/auth.service';
import { HttpGenericService } from '../../../../../core/http';
import { ApiError, problemTypeSlug } from '../../../../../core/models/problem-details.model';

import {
  AdminAccount,
  PlatformRole,
  ProblemDetail,
  RoleChangeRequest,
  UserListItem,
} from './admin-account.models';

/** users-service directory, routed by the Gateway under `/api/users`. */
export const USERS_ENDPOINT = '/users';

/**
 * Data access for administrator accounts (HU03, Slice 03). Tema 01 owns the
 * accounts: the Backoffice reads its directory and changes roles through
 * `PATCH /api/users/{id}/role`; users-service enforces the last ADMIN rule.
 */
@Injectable({ providedIn: 'root' })
export class AdminAccountsService {
  private readonly httpService = inject(HttpGenericService);
  private readonly authService = inject(AuthService);

  /** Id of the account in session, or `null` while it is unknown. */
  readonly currentUserId = computed(() => this.authService.currentUser()?.id ?? null);

  /** Reactive query for the users-service directory (active accounts, newest first). */
  usersResource(): HttpResourceRef<UserListItem[] | undefined> {
    return this.httpService.resource<UserListItem[]>(() => USERS_ENDPOINT);
  }

  /**
   * Changes the role of an existing account.
   *
   * @param userId users-service account id (UUID)
   * @param role new role
   */
  changeRole(userId: string, role: PlatformRole): Observable<void> {
    return this.httpService.patch<void, RoleChangeRequest>(
      `${USERS_ENDPOINT}/${encodeURIComponent(userId)}/role`,
      { role },
    );
  }
}

/** Keeps the ADMIN accounts of the directory and shapes them for the table. */
export function toAdminAccounts(users: UserListItem[]): AdminAccount[] {
  return users
    .filter(user => user.role === 'ADMIN')
    .map(user => ({
      id: user.id,
      fullName: [user.firstNames, user.lastNames].filter(Boolean).join(' ').trim() || user.email,
      email: user.email,
      accountStatus: user.accountStatus,
      createdAt: user.createdAt,
    }));
}

/**
 * Why the current admin cannot revoke the target, or `null` when it can.
 * users-service rejects the last ADMIN demotion but not a self demotion, so
 * the self check only lives here.
 */
export function revocationBlockReason(
  targetId: string,
  currentUserId: string | null,
  activeAdmins: number,
): string | null {
  if (currentUserId === null) {
    return 'No se pudo identificar tu sesión: recargá la página antes de revocar roles.';
  }
  if (targetId === currentUserId) {
    return 'No podés revocar tu propio rol de administrador.';
  }
  if (activeAdmins <= 1) {
    return 'Debe quedar al menos un administrador activo en la plataforma.';
  }
  return null;
}

/**
 * Last segment of a problem+json `type` URI, e.g. `last-admin`.
 *
 * `HttpErrorResponse` is read for callers that hit the raw `HttpClient`
 * directly; `ApiError` is what actually reaches this service's callers,
 * since `authInterceptor` (core) converts every problem+json error response
 * into one before it propagates.
 */
export function problemTypeOf(error: unknown): string | null {
  if (error instanceof ApiError) {
    return error.slug ?? problemTypeSlug(error.problem);
  }
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const type = (error.error as ProblemDetail | null)?.type;
  return typeof type === 'string' && type ? (type.split('/').pop() ?? null) : null;
}

/**
 * Message for a failed role change. It branches on the problem+json `type`,
 * as the users-service contract requires, never on the status code.
 */
export function describeRoleChangeError(error: unknown, fallback: string): string {
  switch (problemTypeOf(error)) {
    case 'last-admin':
      return 'Debe quedar al menos un administrador activo en la plataforma.';
    case 'access-denied':
      return 'No tenés permisos sobre esa cuenta, o la cuenta no existe.';
    case 'validation':
      return 'El identificador de la cuenta no es válido.';
    default: {
      const detail =
        error instanceof ApiError
          ? error.problem.detail
          : error instanceof HttpErrorResponse
            ? (error.error as ProblemDetail | null)?.detail
            : null;
      return typeof detail === 'string' && detail ? detail : fallback;
    }
  }
}
