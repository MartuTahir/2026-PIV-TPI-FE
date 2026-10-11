import { PaginatedResponse, PaginationMeta } from '../../../core/models';

/**
 * Channel a student entered the cohort through, mirroring the backend
 * `OriginChannel` enum.
 */
export type RosterOriginChannel = 'MANUAL_PROFESOR' | 'CSV_PROFESOR' | 'AUTO_ENROLLMENT_STUDENT';

/**
 * Lifecycle status of a student inside the cohort roster.
 */
export type RosterStatus = 'REQUESTED' | 'APPROVED' | 'ENROLLED' | 'EXPIRED';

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
  registrationDate?: string;
  createdAt?: string;
}

/**
 * Raw Spring Boot paginated response contract returned by the
 * "official roster of the cohort" endpoint.
 */
export interface CohortRosterPageResponse {
  content: RosterStudent[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/**
 * Endpoint that lists one page of the official cohort roster.
 * The `{cohortId}` placeholder is interpolated by the data-access service.
 * Returns `student_number` and `institutional_email` rows, plus the optional
 * `first_name` / `last_name` columns when the roster was uploaded with them.
 */
export const COHORT_ROSTER_ENDPOINT = '/course/course-cohorts/{cohortId}/students';

/**
 * Endpoint that streams the full roster as a CSV file. The backend generates
 * the CSV payload, so no client-side serialization is required.
 * The `{cohortId}` placeholder is interpolated by the service.
 */
export const COHORT_ROSTER_EXPORT_ENDPOINT = '/course/course-cohorts/{cohortId}/student-roster';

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
