import { CohortProfessorRole, CohortStatus } from './course-cohort.models';

/**
 * Detailed representation of a course cohort for the cohort layout.
 */
export interface CourseCohortDetail {
  id: string;
  courseBaseId: string;
  courseBaseName: string;
  professorId?: string;
  status: CohortStatus;
  invitationCode?: string;
  startDate: string;
  endDate: string;
  professorRole?: CohortProfessorRole;
  isActive?: boolean;
  courseCohortOriginId?: string;
  createdAt?: string;
  settings?: Record<string, unknown>;
}

/**
 * Valid roles returned by the backend membership endpoint.
 */
export type CohortMembershipRole =
  | 'STUDENT'
  | 'GESTOR'
  | 'PROFESOR'
  | 'PROFESOR_LECTURA'
  | 'PROFESSOR'
  | 'PROFESSOR_READ_ONLY'
  | 'MANAGER';

/**
 * Membership resolution response from GET /course-cohorts/{id}/membership.
 */
export interface CohortMembershipResponse {
  courseCohortId: string;
  role: CohortMembershipRole;
  canRead: boolean;
  canWrite: boolean;
}
