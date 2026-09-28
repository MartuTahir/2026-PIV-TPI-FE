/** Platform roles of users-service (Tema 01). */
export type PlatformRole = 'ADMIN' | 'GESTOR' | 'PROFESSOR' | 'STUDENT';

/** Roles an ADMIN can be moved to when the ADMIN role is revoked. */
export type NonAdminRole = Exclude<PlatformRole, 'ADMIN'>;

/**
 * Account of the users-service directory, as returned by `GET /api/users`
 * (users-service `UserListItemResponse`). Only ADMIN callers see every role.
 */
export interface UserListItem {
  id: string;
  firstNames?: string | null;
  lastNames?: string | null;
  legajo?: string | null;
  email: string;
  role: PlatformRole;
  accountStatus: string;
  createdAt: string;
}

/** Administrator account shown in the Backoffice (HU03, Slice 03). */
export interface AdminAccount {
  id: string;
  fullName: string;
  email: string;
  accountStatus: string;
  createdAt: string;
}

/** Body of `PATCH /api/users/{id}/role` (users-service `RoleChangeRequest`). */
export interface RoleChangeRequest {
  role: PlatformRole;
}

/** Payload emitted by the grant modal: the existing users-service account to promote. */
export interface GrantAdminRoleRequest {
  userId: string;
}

/**
 * RFC 7807 problem+json returned by users-service. `type` is a URI such as
 * `https://tpi.utn.frc/errors/last-admin`.
 */
export interface ProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
}
