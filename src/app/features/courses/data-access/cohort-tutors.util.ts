/**
 * Deduplicated helper for teaching staff and current-user identification
 * across Course Cohort components.
 */

export interface CohortTutorInfo {
  readonly id?: string;
  readonly name: string;
  readonly email?: string;
  readonly role?: string;
  readonly isCurrentUser?: boolean;
}

export interface CurrentUserIdentity {
  readonly id?: string;
  readonly email?: string;
  readonly firstName?: string;
  readonly lastName?: string;
}

/**
 * Checks whether a tutor entry matches the current authenticated user identity
 * by ID, institutional email, or full name.
 */
export function isTutorCurrentUser(
  tutor: { readonly id?: string; readonly email?: string; readonly name?: string },
  currentUser: CurrentUserIdentity | null | undefined,
): boolean {
  if (!currentUser) return false;
  const currentEmail = currentUser.email?.toLowerCase().trim();
  const currentUserId = currentUser.id;
  const currentFullName = `${currentUser.firstName ?? ''} ${currentUser.lastName ?? ''}`
    .trim()
    .toLowerCase();

  const matchesId =
    tutor.id !== undefined && currentUserId !== undefined && tutor.id === currentUserId;
  const matchesEmail =
    tutor.email !== undefined &&
    currentEmail !== undefined &&
    tutor.email.toLowerCase().trim() === currentEmail;
  const matchesName =
    tutor.name !== undefined &&
    currentFullName.length > 0 &&
    tutor.name.toLowerCase().trim() === currentFullName;

  return Boolean(matchesId || matchesEmail || matchesName);
}

/**
 * Extracts and maps teaching staff from cohort settings, annotating whether
 * each tutor matches the current user.
 */
export function extractTutorsList(
  settings: Record<string, unknown> | null | undefined,
  currentUser: CurrentUserIdentity | null | undefined,
): CohortTutorInfo[] {
  const rawProfs = settings?.['professors'] ?? settings?.['teachers'] ?? settings?.['tutors'];
  if (!Array.isArray(rawProfs) || rawProfs.length === 0) {
    return [];
  }
  return rawProfs
    .filter(
      (p): p is Record<string, unknown> | string =>
        (typeof p === 'object' && p !== null) || typeof p === 'string',
    )
    .map(p => {
      if (typeof p === 'object') {
        const name = typeof p['name'] === 'string' ? p['name'] : 'Profesor';
        const email = typeof p['email'] === 'string' ? p['email'] : undefined;
        const role = typeof p['role'] === 'string' ? p['role'] : undefined;
        const id =
          typeof p['id'] === 'string'
            ? p['id']
            : typeof p['professorId'] === 'string'
              ? p['professorId']
              : undefined;

        const isCurrentUser = isTutorCurrentUser({ id, email, name }, currentUser);
        return {
          ...(id !== undefined ? { id } : {}),
          name,
          email,
          role,
          isCurrentUser,
        };
      }
      const str = String(p);
      const isCurrentUser = isTutorCurrentUser({ name: str }, currentUser);
      return { id: str, name: str, isCurrentUser };
    });
}
