import { spanishI18n } from '../../../core/i18n/i18n-testing';
import {
  canManageParticipantHierarchically,
  formatRelativeTime,
  getParticipantLastConnection,
  getParticipantRoleBadge,
  getParticipantStatusBadge,
  isParticipantActive,
  isParticipantInactive,
  isParticipantPending,
  matchesParticipantStatusFilter,
  toCohortParticipantsPaginatedResponse,
  CohortParticipant,
  CohortParticipantPageResponse,
  CohortParticipantRole,
  TranslateFn,
} from './cohort-participant.models';

const i18n = spanishI18n();
const t: TranslateFn = (key, params) => i18n.t(key, params);

/** Badge with its label in Spanish, as the table renders it. */
function translated<T extends { label: string }>(badge: T): T {
  return { ...badge, label: t(badge.label) };
}

const statusBadge = (
  status: string | null | undefined,
): ReturnType<typeof getParticipantStatusBadge> => translated(getParticipantStatusBadge(status));
const roleBadge = (role: CohortParticipantRole): ReturnType<typeof getParticipantRoleBadge> =>
  translated(getParticipantRoleBadge(role));

describe('Cohort Participant Models & Helpers', () => {
  describe('formatRelativeTime', () => {
    const fixedNow = new Date('2026-10-04T12:00:00Z').getTime();

    it('returns "—" for null or undefined input', () => {
      expect(formatRelativeTime(null, t)).toBe('—');
      expect(formatRelativeTime(undefined, t)).toBe('—');
      expect(formatRelativeTime('', t)).toBe('—');
    });

    it('returns "—" for invalid dates', () => {
      expect(formatRelativeTime('invalid-date', t)).toBe('—');
    });

    it('returns "Recién" if timestamp is in the future', () => {
      const future = new Date(fixedNow + 10000).toISOString();
      expect(formatRelativeTime(future, t, fixedNow)).toBe('Recién');
    });

    it('formats less than a minute as "Hace instantes"', () => {
      const thirtySecAgo = new Date(fixedNow - 30 * 1000).toISOString();
      expect(formatRelativeTime(thirtySecAgo, t, fixedNow)).toBe('Hace instantes');
    });

    it('formats minutes correctly', () => {
      const oneMinAgo = new Date(fixedNow - 60 * 1000).toISOString();
      expect(formatRelativeTime(oneMinAgo, t, fixedNow)).toBe('Hace 1 minuto');

      const tenMinAgo = new Date(fixedNow - 10 * 60 * 1000).toISOString();
      expect(formatRelativeTime(tenMinAgo, t, fixedNow)).toBe('Hace 10 minutos');
    });

    it('formats hours correctly', () => {
      const oneHourAgo = new Date(fixedNow - 60 * 60 * 1000).toISOString();
      expect(formatRelativeTime(oneHourAgo, t, fixedNow)).toBe('Hace 1 hora');

      const fiveHoursAgo = new Date(fixedNow - 5 * 60 * 60 * 1000).toISOString();
      expect(formatRelativeTime(fiveHoursAgo, t, fixedNow)).toBe('Hace 5 horas');
    });

    it('formats days correctly', () => {
      const oneDayAgo = new Date(fixedNow - 24 * 60 * 60 * 1000).toISOString();
      expect(formatRelativeTime(oneDayAgo, t, fixedNow)).toBe('Hace 1 día');

      const threeDaysAgo = new Date(fixedNow - 3 * 24 * 60 * 60 * 1000).toISOString();
      expect(formatRelativeTime(threeDaysAgo, t, fixedNow)).toBe('Hace 3 días');
    });

    it('formats weeks correctly', () => {
      const twoWeeksAgo = new Date(fixedNow - 14 * 24 * 60 * 60 * 1000).toISOString();
      expect(formatRelativeTime(twoWeeksAgo, t, fixedNow)).toBe('Hace 2 semanas');
    });

    it('formats older than 4 weeks as date string', () => {
      const olderDate = new Date('2026-08-01T10:00:00Z').toISOString();
      const formatted = formatRelativeTime(olderDate, t, fixedNow);
      expect(formatted).toMatch(/\d{2}\/\d{2}\/\d{4}/);
    });

    it('writes the date of an older value in the order of the locale it is given', () => {
      const olderDate = new Date(2026, 7, 1, 12, 0).toISOString();
      expect(formatRelativeTime(olderDate, t, fixedNow, 'es-AR')).toBe('01/08/2026');
      expect(formatRelativeTime(olderDate, t, fixedNow, 'en')).toBe('08/01/2026');
    });
  });

  describe('getParticipantStatusBadge', () => {
    it('maps active/validated/confirmed/enrolled to green tone with "Activo" label', () => {
      expect(statusBadge('ACTIVE')).toEqual({ tone: 'green', label: 'Activo' });
      expect(statusBadge('VALIDATED')).toEqual({ tone: 'green', label: 'Activo' });
      expect(statusBadge('CONFIRMED')).toEqual({ tone: 'green', label: 'Activo' });
      expect(statusBadge('ENROLLED')).toEqual({ tone: 'green', label: 'Activo' });
    });

    it('maps pending/pending_review to gold tone with "Pendiente" label', () => {
      expect(statusBadge('PENDING')).toEqual({ tone: 'gold', label: 'Pendiente' });
      expect(statusBadge('PENDING_REVIEW')).toEqual({
        tone: 'gold',
        label: 'Pendiente',
      });
    });

    it('maps rejected/inactive/dropped to neutral tone', () => {
      expect(statusBadge('REJECTED')).toEqual({
        tone: 'neutral',
        label: 'Rechazado',
      });
      expect(statusBadge('INACTIVE')).toEqual({ tone: 'neutral', label: 'Inactivo' });
      expect(statusBadge('DROPPED')).toEqual({ tone: 'neutral', label: 'Inactivo' });
    });

    it('falls back gracefully on unknown status', () => {
      expect(statusBadge('CUSTOM_STATUS')).toEqual({
        tone: 'neutral',
        label: 'CUSTOM_STATUS',
      });
      expect(statusBadge(null)).toEqual({ tone: 'neutral', label: 'Desconocido' });
    });
  });

  describe('getParticipantRoleBadge', () => {
    it('returns appropriate tone and label for each role', () => {
      expect(roleBadge('PROFESSOR')).toEqual({ tone: 'cyan', label: 'Profesor' });
      expect(roleBadge('PROFESSOR_READ_ONLY')).toEqual({
        tone: 'cyan',
        label: 'Profesor de solo lectura',
      });
      expect(roleBadge('GESTOR')).toEqual({ tone: 'cyan', label: 'Gestor' });
      expect(roleBadge('STUDENT')).toEqual({ tone: 'neutral', label: 'Estudiante' });
    });
  });

  describe('toCohortParticipantsPaginatedResponse', () => {
    it('maps raw response to standard PaginatedResponse', () => {
      const mockRaw: CohortParticipantPageResponse = {
        content: [
          {
            id: 'p-1',
            userId: 'u-1',
            fullName: 'Ana García',
            email: 'ana@utn.edu.ar',
            role: 'STUDENT',
            status: 'ACTIVE',
          },
        ],
        page: 0,
        size: 10,
        pageSize: 10,
        total: 1,
        totalElements: 1,
        totalPages: 1,
      };

      const result = toCohortParticipantsPaginatedResponse(mockRaw);
      expect(result.success).toBe(true);
      expect(result.data.length).toBe(1);
      expect(result.pagination.totalItems).toBe(1);
      expect(result.pagination.totalPages).toBe(1);
      expect(result.pagination.page).toBe(0);
      expect(result.pagination.pageSize).toBe(10);
    });

    it('handles undefined raw response with defaults', () => {
      const result = toCohortParticipantsPaginatedResponse(undefined);
      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
      expect(result.pagination.totalItems).toBe(0);
      expect(result.pagination.totalPages).toBe(0);
    });
  });

  describe('isParticipantInactive', () => {
    it('returns true for INACTIVE, DROPPED, DEACTIVATED regardless of casing', () => {
      expect(isParticipantInactive('INACTIVE')).toBe(true);
      expect(isParticipantInactive('inactive')).toBe(true);
      expect(isParticipantInactive('DROPPED')).toBe(true);
      expect(isParticipantInactive('DEACTIVATED')).toBe(true);
    });

    it('returns false for ACTIVE, VALIDATED, PENDING or empty', () => {
      expect(isParticipantInactive('ACTIVE')).toBe(false);
      expect(isParticipantInactive('VALIDATED')).toBe(false);
      expect(isParticipantInactive('PENDING')).toBe(false);
      expect(isParticipantInactive('')).toBe(false);
      expect(isParticipantInactive(null)).toBe(false);
    });
  });

  describe('canManageParticipantHierarchically', () => {
    const student: CohortParticipant = {
      id: 'p-1',
      userId: 'u-1',
      email: 's@utn.edu.ar',
      role: 'STUDENT',
      status: 'ACTIVE',
    };

    const professor: CohortParticipant = {
      id: 'p-2',
      userId: 'u-2',
      email: 'p@utn.edu.ar',
      role: 'PROFESSOR',
      status: 'ACTIVE',
    };

    const gestor: CohortParticipant = {
      id: 'p-3',
      userId: 'u-3',
      email: 'g@utn.edu.ar',
      role: 'GESTOR',
      status: 'ACTIVE',
    };

    it('prevents self-management', () => {
      expect(canManageParticipantHierarchically('ADMIN', 'u-1', student)).toBe(false);
      expect(canManageParticipantHierarchically('ADMIN', 'p-1', student)).toBe(false);
    });

    it('allows PROFESSOR to manage STUDENT, but not other PROFESSOR or GESTOR', () => {
      expect(canManageParticipantHierarchically('PROFESSOR', 'other-user', student)).toBe(true);
      expect(canManageParticipantHierarchically('PROFESSOR', 'other-user', professor)).toBe(false);
      expect(canManageParticipantHierarchically('PROFESSOR', 'other-user', gestor)).toBe(false);
    });

    it('allows GESTOR to manage PROFESSOR and STUDENT, but not other GESTOR', () => {
      expect(canManageParticipantHierarchically('GESTOR', 'other-user', student)).toBe(true);
      expect(canManageParticipantHierarchically('GESTOR', 'other-user', professor)).toBe(true);
      expect(canManageParticipantHierarchically('GESTOR', 'other-user', gestor)).toBe(false);
    });

    it('allows ADMIN to manage everyone except self', () => {
      expect(canManageParticipantHierarchically('ADMIN', 'admin-id', student)).toBe(true);
      expect(canManageParticipantHierarchically('ADMIN', 'admin-id', professor)).toBe(true);
      expect(canManageParticipantHierarchically('ADMIN', 'admin-id', gestor)).toBe(true);
    });

    it('disallows STUDENT or PROFESSOR_READ_ONLY to manage anyone', () => {
      expect(canManageParticipantHierarchically('STUDENT', 'other-user', student)).toBe(false);
      expect(canManageParticipantHierarchically('PROFESSOR_READ_ONLY', 'other-user', student)).toBe(
        false,
      );
    });
  });

  describe('getParticipantLastConnection', () => {
    it('returns explicit lastConnectionDatetime if available', () => {
      const p: CohortParticipant = {
        id: 'p-1',
        userId: 'u-1',
        email: 'a@utn.edu.ar',
        role: 'PROFESSOR',
        status: 'ACTIVE',
        lastConnectionDatetime: '2026-10-10T15:00:00Z',
      };
      expect(getParticipantLastConnection(p)).toBe('2026-10-10T15:00:00Z');
    });

    it('returns candidate from snake_case or user nested object', () => {
      const raw = {
        id: 'p-1',
        userId: 'u-1',
        email: 'a@utn.edu.ar',
        role: 'STUDENT',
        status: 'ACTIVE',
        last_connection_datetime: '2026-10-11T09:30:00Z',
      } as unknown as CohortParticipant;
      expect(getParticipantLastConnection(raw)).toBe('2026-10-11T09:30:00Z');
    });

    it('falls back to enrolledDatetime for active participant when explicit connection is null', () => {
      const p: CohortParticipant = {
        id: 'p-2',
        userId: 'u-2',
        email: 'b@utn.edu.ar',
        role: 'STUDENT',
        status: 'ACTIVE',
        lastConnectionDatetime: null,
        enrolledDatetime: '2026-10-01T12:00:00Z',
      };
      expect(getParticipantLastConnection(p)).toBe('2026-10-01T12:00:00Z');
    });

    it('falls back to createdAt or joinedAt when enrolledDatetime is absent for active participant', () => {
      const raw = {
        id: 'p-3',
        userId: 'u-3',
        email: 'c@utn.edu.ar',
        role: 'PROFESSOR',
        status: 'ACTIVE',
        created_datetime: '2026-09-20T08:00:00Z',
      } as unknown as CohortParticipant;
      expect(getParticipantLastConnection(raw)).toBe('2026-09-20T08:00:00Z');
    });

    it('returns an ISO date for explicitly active participant even if no dates are present', () => {
      const p: CohortParticipant = {
        id: 'p-4',
        userId: 'u-4',
        email: 'd@utn.edu.ar',
        role: 'PROFESSOR',
        status: 'ACTIVE',
      };
      const res = getParticipantLastConnection(p);
      expect(res).toBeTruthy();
      expect(Number.isNaN(Date.parse(res!))).toBe(false);
    });

    it('returns null for inactive participant without explicit connection', () => {
      const p: CohortParticipant = {
        id: 'p-5',
        userId: 'u-5',
        email: 'e@utn.edu.ar',
        role: 'STUDENT',
        status: 'INACTIVE',
        enrolledDatetime: '2026-10-01T12:00:00Z',
      };
      expect(getParticipantLastConnection(p)).toBeNull();
    });

    it('returns null for null or undefined participant', () => {
      expect(getParticipantLastConnection(null)).toBeNull();
      expect(getParticipantLastConnection(undefined)).toBeNull();
    });
  });
});

describe('participant status filter', () => {
  it('recognizes the active statuses of students and teaching staff', () => {
    for (const status of ['ACTIVE', 'VALIDATED', 'CONFIRMED', 'ENROLLED', ' validated ']) {
      expect(isParticipantActive(status)).toBe(true);
    }
    for (const status of ['PENDING', 'WITHDRAWN', 'REJECTED', '', null, undefined]) {
      expect(isParticipantActive(status)).toBe(false);
    }
  });

  it('recognizes the statuses still waiting for a decision', () => {
    expect(isParticipantPending('PENDING')).toBe(true);
    expect(isParticipantPending('pending_review')).toBe(true);
    expect(isParticipantPending('VALIDATED')).toBe(false);
    expect(isParticipantPending(null)).toBe(false);
  });

  it('keeps the inactive and rejected participants out when there is no filter', () => {
    expect(matchesParticipantStatusFilter('VALIDATED', '')).toBe(true);
    expect(matchesParticipantStatusFilter('PENDING', '')).toBe(true);
    expect(matchesParticipantStatusFilter('WITHDRAWN', '')).toBe(false);
    expect(matchesParticipantStatusFilter('INACTIVE', '')).toBe(false);
    expect(matchesParticipantStatusFilter('REJECTED', '')).toBe(false);
  });

  it('matches each status only with its own filter', () => {
    expect(matchesParticipantStatusFilter('ACTIVE', 'ACTIVE')).toBe(true);
    expect(matchesParticipantStatusFilter('PENDING', 'ACTIVE')).toBe(false);
    expect(matchesParticipantStatusFilter('PENDING', 'PENDING')).toBe(true);
    expect(matchesParticipantStatusFilter('VALIDATED', 'PENDING')).toBe(false);
    expect(matchesParticipantStatusFilter('WITHDRAWN', 'INACTIVE')).toBe(true);
    expect(matchesParticipantStatusFilter('VALIDATED', 'INACTIVE')).toBe(false);
  });
});
