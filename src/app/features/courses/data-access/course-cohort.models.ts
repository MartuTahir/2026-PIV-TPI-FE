import { PaginatedResponse, PaginationMeta } from '../../../core/models';

/**
 * Possible lifecycle statuses for a course cohort.
 */
export type CohortStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';

/**
 * Roles a professor can hold within a course cohort.
 *
 * The courses service keeps its institutional roles in Spanish, so this type
 * mirrors the wire contract exactly and its literals must not be renamed.
 * Reference the roles through the `CohortRole` constants instead of writing
 * the literals by hand.
 */
export type CohortProfessorRole = 'GESTOR' | 'PROFESOR' | 'PROFESOR_LECTURA';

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
  Professor: 'PROFESOR',
  ReadOnlyProfessor: 'PROFESOR_LECTURA',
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
