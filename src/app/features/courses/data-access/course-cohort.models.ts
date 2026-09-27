/**
 * Possible lifecycle statuses for a course cohort.
 */
export type CohortStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';

export type CohortModality = 'PRESENTIAL' | 'VIRTUAL' | 'HYBRID';

/**
 * Roles a professor can hold within a course cohort.
 * Aligned with tpi-course backend enum ('GESTOR', 'PROFESSOR', 'PROFESSOR_READ_ONLY').
 */
export type CohortProfessorRole = 'GESTOR' | 'PROFESSOR' | 'PROFESSOR_READ_ONLY';

/**
 * Cohort summary item returned for the authenticated professor.
 */
export interface CourseCohortItem {
  id: string;
  courseBaseName: string;
  status: CohortStatus;
  startDate: string;
  endDate: string;
  professorRole: CohortProfessorRole;
  invitationCode?: string;
  settings?: Record<string, unknown>;
}

/**
 * Paginated response containing cohort items and pagination metadata.
 */
export interface CourseCohortPageResponse {
  content: CourseCohortItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Payload accepted by the Course Cohort creation endpoint. */
export interface CreateCourseCohortRequest {
  courseBaseId: string;
  startDate: string;
  endDate: string;
  professorId?: string;
  professorIds?: string[];
  settings?: Record<string, unknown>;
}

/** Course Cohort returned by the courses microservice. */
export interface CourseCohortResponse {
  id: string;
  courseBaseId: string;
  courseBaseName?: string;
  professorId?: string;
  status: CohortStatus;
  invitationCode?: string;
  isActive?: boolean;
  courseCohortOriginId?: string;
  startDate: string;
  endDate: string;
  createdAt?: string;
  settings?: Record<string, unknown>;
}
