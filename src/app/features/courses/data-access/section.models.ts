import { PaginatedResponse, PaginationMeta } from '../../../core/models';

/**
 * Section of a course cohort as returned by the tpi-course backend.
 * Field names mirror the backend contract (camelCase) for both the list
 * item and the detail endpoints, which share the same schema.
 */
export interface SectionResponse {
  id: string;
  courseCohortId: string;
  title: string;
  description: string;
  orderIndex: number;
  isVisible: boolean;
  isActive: boolean;
  activeActivityCount: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * Payload to create a section within a cohort.
 * Visibility defaults to false (hidden); an omitted orderIndex appends at the end.
 */
export interface CreateSectionRequest {
  title: string;
  description?: string;
  orderIndex?: number;
  isVisible?: boolean;
}

/**
 * Payload to update an existing section (title, description, visibility).
 */
export interface UpdateSectionRequest {
  title: string;
  description?: string;
  isVisible?: boolean;
}

/**
 * Payload to reorder the active sections of a cohort. Must contain the complete
 * set of active section IDs, without duplicates.
 */
export interface ReorderSectionsRequest {
  orderedSectionIds: string[];
}

/**
 * Raw Spring Boot paginated response contract from the cohort sections endpoint.
 */
export interface SectionPageResponse {
  content: SectionResponse[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/**
 * Maximum page size allowed by the backend for the sections listing.
 */
export const SECTIONS_PAGE_SIZE = 50;

/**
 * Adapts a Spring Page response into the repository standard PaginatedResponse contract.
 */
export function toSectionPaginatedResponse(
  raw: SectionPageResponse | undefined,
): PaginatedResponse<SectionResponse> {
  const content = raw?.content ?? [];
  const meta: PaginationMeta = {
    page: raw?.page ?? 0,
    pageSize: raw?.size ?? SECTIONS_PAGE_SIZE,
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
 * Visual descriptor for a section's visibility, ensuring the state is never
 * conveyed by color alone (icon + text label + screen-reader label).
 */
export interface VisibilityConfig {
  label: string;
  tone: 'green' | 'neutral';
  icon: 'check' | 'lock';
  ariaLabel: string;
}

/**
 * Resolves the accessible visibility descriptor for a section.
 */
export function visibilityConfig(isVisible: boolean): VisibilityConfig {
  return isVisible
    ? {
        label: 'Visible',
        tone: 'green',
        icon: 'check',
        ariaLabel: 'Visibilidad: visible para los estudiantes',
      }
    : {
        label: 'Oculta',
        tone: 'neutral',
        icon: 'lock',
        ariaLabel: 'Visibilidad: oculta para los estudiantes',
      };
}
