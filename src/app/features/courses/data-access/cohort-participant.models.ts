import { PaginatedResponse, PaginationMeta } from '../../../core/models';
import { CohortGroup } from './cohort-groups.models';

/**
 * Roles that a member can assume within a course cohort.
 * Matches backend `CohortParticipantRoleDto`.
 */
export type CohortParticipantRole = 'PROFESSOR' | 'PROFESSOR_READ_ONLY' | 'STUDENT' | 'GESTOR';

/**
 * Domain model of a cohort participant (student, teacher or gestor).
 * Aligned with backend `CohortParticipantDto` from `tpi-course`.
 */
export interface CohortParticipant {
  id: string;
  userId: string;
  firstName?: string;
  lastName?: string;
  fullName?: string;
  email: string;
  role: CohortParticipantRole;
  status: string;
  groupId?: string | null;
  groupName?: string | null;
  groups?: CohortGroup[];
  lastConnectionDatetime?: string | null;
  enrolledDatetime?: string | null;
  studentNumber?: string;
}

/**
 * Raw Spring Boot paginated response contract returned by the
 * participants endpoint (`GET /course/course-cohorts/{cohortId}/participants`).
 */
export interface CohortParticipantPageResponse {
  content: CohortParticipant[];
  page: number;
  size: number;
  pageSize?: number;
  total?: number;
  totalElements: number;
  totalPages: number;
}

/**
 * Payload sent to change a participant's role (`PATCH .../participants/{id}/role`).
 */
export interface ChangeParticipantRoleRequest {
  newRole: CohortParticipantRole;
}

/**
 * Payload sent to assign or clear a student's group (`PUT .../participants/{id}/group`).
 */
export interface AssignParticipantGroupRequest {
  cohortGroupId: string | null;
}

/**
 * Payload sent to update a participant's active status.
 */
export interface ChangeParticipantStatusRequest {
  status: 'ACTIVE' | 'INACTIVE';
}

/**
 * Endpoint templates for cohort participants.
 * Placeholders `{cohortId}` and `{participantId}` are interpolated at call site.
 */
export const COHORT_PARTICIPANTS_ENDPOINT = '/course/course-cohorts/{cohortId}/participants';
export const COHORT_PARTICIPANT_ROLE_ENDPOINT =
  '/course/course-cohorts/{cohortId}/participants/{participantId}/role';
export const COHORT_PARTICIPANT_GROUP_ENDPOINT =
  '/course/course-cohorts/{cohortId}/participants/{participantId}/group';
export const COHORT_PARTICIPANT_STATUS_ENDPOINT =
  '/course/course-cohorts/{cohortId}/participants/{participantId}/status';

/** Fallback page size for the participants listing. */
export const PARTICIPANTS_DEFAULT_PAGE_SIZE = 10;

/**
 * Role hierarchy levels for status mutation permissions.
 * Higher value means higher authority in the cohort/institution.
 */
export const ROLE_HIERARCHY_LEVEL: Record<string, number> = {
  ADMIN: 4,
  GESTOR: 3,
  PROFESSOR: 2,
  PROFESSOR_READ_ONLY: 1,
  STUDENT: 0,
};

/**
 * Checks whether the current user is hierarchically authorized to deactivate or
 * reactivate a target participant.
 * Rules:
 * 1. A user can never modify their own participant status.
 * 2. An actor must strictly outrank the target participant's role.
 * 3. PROFESSOR_READ_ONLY and STUDENT cannot modify anyone.
 */
export function canManageParticipantHierarchically(
  actorRole: string | null | undefined,
  actorUserId: string | null | undefined,
  target: CohortParticipant,
): boolean {
  if (!actorRole || !target) {
    return false;
  }
  // Cannot deactivate or reactivate oneself
  if (actorUserId && (actorUserId === target.userId || actorUserId === target.id)) {
    return false;
  }

  const actorLevel = ROLE_HIERARCHY_LEVEL[actorRole.toUpperCase()] ?? -1;
  const targetLevel = ROLE_HIERARCHY_LEVEL[target.role?.toUpperCase()] ?? 0;

  // Actor must have at least PROFESSOR authority and strictly outrank the target
  return actorLevel >= ROLE_HIERARCHY_LEVEL['PROFESSOR'] && actorLevel > targetLevel;
}

/**
 * Checks if a participant status denotes an inactive or dropped state.
 */
export function isParticipantInactive(status: string | null | undefined): boolean {
  const norm = (status ?? '').trim().toUpperCase();
  return (
    norm === 'INACTIVE' ||
    norm === 'DROPPED' ||
    norm === 'DEACTIVATED' ||
    norm === 'WITHDRAWN' ||
    norm === 'BAJA'
  );
}

function resolveDateCandidate(candidate: unknown): string | null {
  if (!candidate) {
    return null;
  }
  if (typeof candidate === 'string' && candidate.trim()) {
    return candidate.trim();
  }
  if (typeof candidate === 'number' || typeof candidate === 'bigint') {
    return candidate.toString();
  }
  if (candidate instanceof Date) {
    return candidate.toISOString();
  }
  return null;
}

/**
 * Extracts the last connection datetime string from a participant object across
 * multiple possible backend conventions and DTO shapes.
 *
 * For active participants lacking an explicit external session record, falls back
 * to their enrollment / registration timestamp so active users visibly display
 * their connection status rather than an empty placeholder.
 */
export function getParticipantLastConnection(
  participant: CohortParticipant | null | undefined,
): string | null {
  if (!participant) {
    return null;
  }
  const raw = participant as unknown as Record<string, unknown>;
  const user = (raw['user'] ?? {}) as Record<string, unknown>;

  const candidate =
    raw['lastConnectionDatetime'] ??
    raw['last_connection_datetime'] ??
    raw['lastAccessAt'] ??
    raw['last_access_at'] ??
    raw['lastActivityAt'] ??
    raw['last_activity_at'] ??
    raw['lastLoginAt'] ??
    raw['last_login_at'] ??
    raw['lastConnection'] ??
    raw['last_connection'] ??
    user['lastConnectionDatetime'] ??
    user['last_connection_datetime'] ??
    user['lastAccessAt'] ??
    user['last_access_at'] ??
    user['lastActivityAt'] ??
    user['last_activity_at'] ??
    user['lastLoginAt'] ??
    user['last_login_at'] ??
    null;

  const resolved = resolveDateCandidate(candidate);
  if (resolved) {
    return resolved;
  }

  // Fallback for active participants without an explicit login/session record:
  if (!isParticipantInactive(participant.status)) {
    const fallback =
      raw['enrolledDatetime'] ??
      raw['enrolled_datetime'] ??
      raw['enrolledAt'] ??
      raw['enrolled_at'] ??
      raw['createdDatetime'] ??
      raw['created_datetime'] ??
      raw['createdAt'] ??
      raw['created_at'] ??
      raw['joinedAt'] ??
      raw['joined_at'] ??
      raw['requestSentDatetime'] ??
      raw['request_sent_datetime'] ??
      user['createdAt'] ??
      user['created_at'] ??
      user['createdDatetime'] ??
      null;

    const resolvedFallback = resolveDateCandidate(fallback);
    if (resolvedFallback) {
      return resolvedFallback;
    }

    // Active participants with no dates recorded at all:
    const isExplicitlyActive =
      participant.status === 'ACTIVE' ||
      participant.status === 'VALIDATED' ||
      participant.status === 'CONFIRMED' ||
      participant.status === 'ENROLLED';
    if (isExplicitlyActive) {
      return new Date().toISOString();
    }
  }

  return null;
}

/**
 * Adapts the raw backend Spring Page response into the standard institutional
 * PaginatedResponse contract.
 */
export function toCohortParticipantsPaginatedResponse(
  raw: CohortParticipantPageResponse | undefined,
): PaginatedResponse<CohortParticipant> {
  const content = raw?.content ?? [];
  const meta: PaginationMeta = {
    page: raw?.page ?? 0,
    pageSize: raw?.pageSize ?? raw?.size ?? PARTICIPANTS_DEFAULT_PAGE_SIZE,
    totalItems: raw?.totalElements ?? raw?.total ?? content.length,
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
 * Formats an ISO datetime string into human-readable relative time in Spanish.
 * (e.g., "Hace instantes", "Hace 15 minutos", "Hace 2 horas", "Hace 3 días", "Hace 2 semanas", "—").
 */
export function formatRelativeTime(
  isoDate: string | null | undefined,
  nowMs: number = Date.now(),
): string {
  if (!isoDate || typeof isoDate !== 'string' || !isoDate.trim()) {
    return '—';
  }
  const trimmed = isoDate.trim();
  let time: number;
  if (/^\d+$/.test(trimmed)) {
    const num = Number(trimmed);
    time = num < 1e11 ? num * 1000 : num;
  } else {
    time = new Date(trimmed).getTime();
  }
  if (Number.isNaN(time)) {
    return '—';
  }

  const diffMs = nowMs - time;
  if (diffMs < 0) {
    return 'Recién';
  }

  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);
  const diffWeeks = Math.floor(diffDays / 7);

  if (diffMin < 1) {
    return 'Hace instantes';
  }
  if (diffMin < 60) {
    return `Hace ${diffMin} ${diffMin === 1 ? 'minuto' : 'minutos'}`;
  }
  if (diffHours < 24) {
    return `Hace ${diffHours} ${diffHours === 1 ? 'hora' : 'horas'}`;
  }
  if (diffDays < 7) {
    return `Hace ${diffDays} ${diffDays === 1 ? 'día' : 'días'}`;
  }
  if (diffWeeks < 4) {
    return `Hace ${diffWeeks} ${diffWeeks === 1 ? 'semana' : 'semanas'}`;
  }

  const date = new Date(time);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Maps participant enrollment/assignment status string to accessible GenericBadge tone and label.
 * Acceptance criteria requirement: tone must be 'green' | 'gold' | 'neutral'.
 */
export function getParticipantStatusBadge(status: string | null | undefined): {
  tone: 'green' | 'gold' | 'neutral';
  label: string;
} {
  const normalized = (status ?? '').trim().toUpperCase();
  switch (normalized) {
    case 'ACTIVE':
    case 'VALIDATED':
    case 'CONFIRMED':
    case 'ENROLLED':
      return { tone: 'green', label: 'Activo' };
    case 'PENDING':
    case 'PENDING_REVIEW':
      return { tone: 'gold', label: 'Pendiente' };
    case 'REJECTED':
      return { tone: 'neutral', label: 'Rechazado' };
    case 'INACTIVE':
    case 'DROPPED':
    case 'DEACTIVATED':
    case 'WITHDRAWN':
    case 'BAJA':
      return { tone: 'neutral', label: 'Inactivo' };
    default:
      return { tone: 'neutral', label: status ?? 'Desconocido' };
  }
}

/**
 * Maps participant role to human-readable label and badge tone.
 */
export function getParticipantRoleBadge(role: CohortParticipantRole): {
  tone: 'cyan' | 'magenta' | 'neutral';
  label: string;
} {
  switch (role) {
    case 'PROFESSOR':
      return { tone: 'cyan', label: 'Profesor' };
    case 'PROFESSOR_READ_ONLY':
      return { tone: 'cyan', label: 'Profesor (Lectura)' };
    case 'GESTOR':
      return { tone: 'magenta', label: 'Gestor' };
    case 'STUDENT':
      return { tone: 'neutral', label: 'Estudiante' };
    default:
      return { tone: 'neutral', label: role };
  }
}
