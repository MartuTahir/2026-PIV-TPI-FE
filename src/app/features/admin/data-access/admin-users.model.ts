import { AccountStatus, Role } from '../../../core/models/auth.model';

/** RF-ROL-03 - este alta manual crea solo ADMIN; matches backend `CreateUserRequest`. */
export interface CreateUserRequest {
  firstNames: string;
  lastNames: string;
  email: string;
  password: string;
}

export interface AdminUser {
  id: string;
  firstNames: string;
  lastNames: string;
  email: string;
  role: Role;
  accountStatus: AccountStatus;
  legajo?: string;
  createdAt?: string;
}

/** Body of `PATCH /api/users/{id}/role` (users-service `RoleChangeRequest`, one role per account). */
export interface ChangeRoleRequest {
  role: Role;
}

export interface DeleteUserRequest {
  password: string;
  twoFactorCode: string;
  usernameConfirmation: string;
}

export type WhitelistRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED';

export interface WhitelistRequest {
  id: string;
  email: string;
  requestedBy?: string;
  status: WhitelistRequestStatus;
  reason?: string;
  rejectionReason?: string;
  createdAt?: string;
  reviewedAt?: string;
  expiresAt?: string;
}

export interface CreateWhitelistRequest {
  email: string;
  reason?: string;
}

/** Role a whitelist entry can grant. An ADMIN may invite ADMIN, GESTOR, or PROFESSOR. */
export type WhitelistableRole = 'ADMIN' | 'GESTOR' | 'PROFESSOR';

/** Matches the backend `AddEmailRequest` record (ADMIN/GESTOR direct add). */
export interface AddEmailRequest {
  email: string;
  role: WhitelistableRole;
}

/** Row of the whitelist itself (ADMIN/GESTOR CRUD) — GET /api/users/whitelist. */
export interface WhitelistEntry {
  id: string;
  email: string;
  role: WhitelistableRole;
  createdAt?: string;
  invitation?: {
    id: string;
    state:
      | 'ISSUED'
      | 'REGISTERING'
      | 'OTP_PENDING'
      | 'VERIFIED'
      | 'SUPERSEDED'
      | 'REVOKED'
      | 'EXPIRED'
      | 'LOCKED';
    expiresAt: string;
  } | null;
}

/** One server-side page of active whitelist entries. */
export interface WhitelistPageResponse {
  content: WhitelistEntry[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Matches the backend `ResolveWhitelistRequest` record. */
export interface ReviewWhitelistRequest {
  approve: boolean;
  rejectionReason?: string;
}
