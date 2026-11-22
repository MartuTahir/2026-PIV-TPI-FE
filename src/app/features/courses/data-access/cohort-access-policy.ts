import type { Role } from '../../../core/models/auth.model';
import type { CohortMembershipResponse } from './cohort-detail.models';
import { CohortRole } from './course-cohort.models';

/** Uses the capability snapshot when ready and a scoped staff fallback while it loads. */
export function canUseCohortCapability(
  state: 'loading' | 'ready' | 'error',
  hasCapability: () => boolean,
  fallbackRole: Role | null,
): boolean {
  if (state === 'ready') return hasCapability();
  return fallbackRole === 'GESTOR' || fallbackRole === 'PROFESSOR';
}

/** Whether the current cohort staff assignment belongs to a manager. */
export function isCohortManager(
  membership: CohortMembershipResponse | null | undefined,
  cohortRole: string | null | undefined,
): boolean {
  return membership?.role === CohortRole.Manager || cohortRole === CohortRole.Manager;
}
