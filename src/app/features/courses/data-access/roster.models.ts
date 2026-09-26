import { PaginatedResponse, PaginationMeta } from '../../../core/models';

/**
 * Student row of the official cohort roster.
 * Consultation columns required by the acceptance criteria (CA1) are modeled:
 * Legajo, Nombre y Apellido, and Email Institucional.
 */
export interface RosterStudent {
  studentNumber: string;
  firstName: string;
  lastName: string;
  institutionalEmail: string;
}

/**
 * Raw Spring Boot paginated response contract from the
 * "official roster of the cohort" endpoint (BE-5 dependency).
 */
export interface CohortRosterPageResponse {
  content: RosterStudent[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/**
 * Endpoint that lists the official cohort roster (BE-5 dependency).
 * The `{cohortId}` placeholder is interpolated by the data-access service.
 */
export const COHORT_ROSTER_ENDPOINT = '/course/course-cohorts/{cohortId}/roster';

/**
 * Endpoint that streams the full roster as a CSV file (pending backend
 * contract). The `{cohortId}` placeholder is interpolated by the service.
 * The backend is responsible for generating the CSV payload.
 */
export const COHORT_ROSTER_EXPORT_ENDPOINT = '/course/course-cohorts/{cohortId}/roster/export';

/** Fallback page size used by the paged roster query. */
export const ROSTER_DEFAULT_PAGE_SIZE = 10;

/**
 * Adapts a Spring Page response into the repository standard
 * PaginatedResponse contract.
 */
export function toCohortRosterPaginatedResponse(
  raw: CohortRosterPageResponse | undefined,
): PaginatedResponse<RosterStudent> {
  const content = raw?.content ?? [];
  const meta: PaginationMeta = {
    page: raw?.page ?? 0,
    pageSize: raw?.size ?? ROSTER_DEFAULT_PAGE_SIZE,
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
