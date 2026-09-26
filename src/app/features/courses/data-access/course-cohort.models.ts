import { PaginatedResponse, PaginationMeta } from '../../../core/models';

/**
 * Possible lifecycle statuses for a course cohort.
 */
export type CohortStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';

/**
 * Roles a professor can hold within a course cohort.
 * Aligned with tpi-course backend enum ('MANAGER', 'PROFESSOR', 'PROFESSOR_READ_ONLY')
 * with fallback support for legacy mock values ('WRITE', 'READ_ONLY', 'GESTOR').
 */
export type CohortProfessorRole =
  | 'GESTOR'
  | 'PROFESOR'
  | 'PROFESOR_LECTURA'
  | 'MANAGER'
  | 'PROFESSOR'
  | 'PROFESSOR_READ_ONLY'
  | 'WRITE'
  | 'READ_ONLY';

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
}

/**
 * Raw Spring Boot paginated response contract from the course-cohorts endpoint.
 */
export interface CourseCohortPageResponse {
  content: CourseCohortItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/**
 * Adapts a Spring Page response into the repository standard PaginatedResponse contract.
 */
export function toCourseCohortPaginatedResponse(
  raw: CourseCohortPageResponse | undefined,
): PaginatedResponse<CourseCohortItem> {
  const content = raw?.content ?? [];
  const meta: PaginationMeta = {
    page: raw?.page ?? 0,
    pageSize: raw?.size ?? 10,
    totalItems: raw?.totalElements ?? content.length,
    totalPages: raw?.totalPages ?? (content.length > 0 ? 1 : 0),
  };

  return {
    data: content,
    pagination: meta,
    success: true,
    timestamp: new Date().toISOString(),
  };
}
