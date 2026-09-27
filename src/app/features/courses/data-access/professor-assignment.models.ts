import { PaginatedResponse, PaginationMeta } from '../../../core/models';

/**
 * Roles a user holds as assigned professor of a course cohort,
 * as returned by the courses microservice wire contract.
 */
export type ProfessorAssignmentRole = 'GESTOR' | 'PROFESSOR' | 'PROFESSOR_READ_ONLY';

/**
 * Roles that can be granted when assigning a new professor through the
 * invitation endpoint. GESTOR is excluded because it is the owner role.
 */
export type AssignableProfessorRole = 'PROFESSOR' | 'PROFESSOR_READ_ONLY';

/** Payload accepted by the course cohort professor invitation endpoint. */
export interface InviteProfessorRequest {
  professorId: string;
  rol: AssignableProfessorRole;
}

/**
 * Flat DTO shared by the professor invitation (POST) and the roster listing
 * (GET) endpoints of the courses microservice (no envelope).
 */
export interface CourseCohortProfessorItem {
  id: string;
  courseCohortId: string;
  professorId: string;
  rol: ProfessorAssignmentRole;
  activo: boolean;
  createdAt: string;
}

/**
 * Raw Spring Boot paginated response of a cohort's assigned professors.
 */
export interface CourseCohortProfessorPageResponse {
  content: CourseCohortProfessorItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/**
 * Adapts a Spring Page response of cohort professors into the repository
 * standard PaginatedResponse contract.
 */
export function toCourseCohortProfessorsPaginatedResponse(
  raw: CourseCohortProfessorPageResponse | undefined,
): PaginatedResponse<CourseCohortProfessorItem> {
  const content = raw?.content ?? [];
  const meta: PaginationMeta = {
    page: raw?.page ?? 0,
    pageSize: raw?.size ?? 20,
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

/**
 * Candidate user eligible to be assigned as a professor of a course cohort.
 * Kept local to the courses feature until the Identity microservice contract
 * exists; the Identity catalog will provide UUID, full name and role.
 */
export interface ProfessorCandidate {
  id: string;
  fullName: string;
  role: 'teacher' | 'student';
}

/**
 * Temporary mock candidate list while the Identity microservice is not available.
 * The ids map to real users of the seed course cohort so the assignment endpoints
 * can be exercised end-to-end; display names are placeholders.
 * @todo Replace with a `/v1/users` resource once Tema 01 exposes the user catalog contract.
 */
export const MOCK_PROFESSOR_CANDIDATES: ProfessorCandidate[] = [
  {
    id: '2db91e4f-a408-4b4f-85ec-a68804984cad',
    fullName: 'María González',
    role: 'teacher',
  },
  {
    id: '60796241-af6a-89aa-8fe7-db6567145100',
    fullName: 'Carlos Rodríguez',
    role: 'teacher',
  },
  {
    id: 'f9e02f69-558b-07f1-eda4-b40d6b9d3aba',
    fullName: 'Lucía Fernández',
    role: 'teacher',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    fullName: 'Sofía López',
    role: 'student',
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    fullName: 'Joaquín Martínez',
    role: 'student',
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    fullName: 'Valentina Pérez',
    role: 'student',
  },
];
