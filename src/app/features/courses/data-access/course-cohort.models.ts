/**
 * Possible lifecycle statuses for a course cohort.
 */
export type CohortStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';

export type CohortModality = 'PRESENTIAL' | 'VIRTUAL' | 'HYBRID';

/**
 * Roles a professor can hold within a course cohort.
 * Aligned with tpi-course backend enum ('GESTOR', 'PROFESSOR', 'PROFESSOR_READ_ONLY').
 * Reference the roles through the `CohortRole` constants instead of writing the literals by hand.
 */
export type CohortProfessorRole = 'GESTOR' | 'PROFESSOR' | 'PROFESSOR_READ_ONLY';

/**
 * English handles for the cohort roles, so feature code stops repeating
 * Spanish literals. The values are the wire literals, which is what keeps
 * comparisons and Set lookups correct against a real API payload.
 *
 * `Manager` stays `GESTOR` on purpose: the institutional role name is part of
 * the platform contract and is kept in Spanish.
 */
export const CohortRole = {
  Manager: 'GESTOR',
  Professor: 'PROFESSOR',
  ReadOnlyProfessor: 'PROFESSOR_READ_ONLY',
} as const satisfies Record<string, CohortProfessorRole>;

/** Roles a member can hold on a cohort, as returned by the membership endpoint. */
export const MembershipRole = {
  ...CohortRole,
  Student: 'STUDENT',
} as const;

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
