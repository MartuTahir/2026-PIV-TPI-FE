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
