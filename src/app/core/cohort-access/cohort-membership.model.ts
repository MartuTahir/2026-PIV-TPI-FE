/**
 * Role the authenticated user holds in a specific Course Cohort, as resolved
 * by the backend's membership endpoint.
 */
export type CohortMembershipRole =
  'STUDENT' | 'PROFESSOR' | 'PROFESSOR_READ_ONLY' | 'MANAGER' | 'GESTOR';

/**
 * Effective membership and permission the authenticated user has over a
 * Course Cohort. Mirrors the backend contract of
 * `GET /course/course-cohorts/{id}/membership`.
 */
export interface CohortMembership {
  courseCohortId: string;
  role: CohortMembershipRole;
  canRead: boolean;
  canWrite: boolean;
}
