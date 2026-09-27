/**
 * Administrator account model (HU03 CA1 to CA4, Slice 3).
 */
export interface AdminAccount {
  id: string;
  username: string;
  fullName: string;
  email: string;
  role: 'ADMIN';
  active: boolean;
  assignedAt: string;
  isCurrentUser?: boolean;
}

/**
 * Payload to grant the administrator role to a user.
 */
export interface GrantAdminRoleRequest {
  userId: string;
  username: string;
  fullName: string;
  email: string;
}

/**
 * Outcome result of an administrator role revocation attempt.
 */
export interface RevocationResult {
  revokedId: string;
  remainingAdminsCount: number;
  message: string;
}
