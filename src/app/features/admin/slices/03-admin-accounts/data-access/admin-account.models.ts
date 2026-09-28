/**
 * Administrator account model for Backoffice UI (HU03 CA1 to CA4, Slice 3).
 * Sourced from Tema 01 users service (/api/users).
 */
export interface AdminAccount {
  id: string;
  firstNames?: string;
  lastNames?: string;
  fullName: string;
  email: string;
  role: string;
  accountStatus: string;
  createdAt: string;
}

/**
 * Payload to grant the administrator role to an existing user in Tema 01.
 */
export interface GrantAdminRoleRequest {
  userId: string;
}

/**
 * Outcome result of an administrator role revocation attempt.
 */
export interface RevocationResult {
  revokedId: string;
  remainingAdminsCount: number;
  message: string;
}

/**
 * Standard RFC 7807 / problem+json error returned by Tema 01.
 */
export interface ProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
}
