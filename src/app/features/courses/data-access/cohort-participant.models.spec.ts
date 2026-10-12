import {
  canManageParticipantHierarchically,
  formatRelativeTime,
  getParticipantLastConnection,
  getParticipantRoleBadge,
  getParticipantStatusBadge,
  isParticipantInactive,
  toCohortParticipantsPaginatedResponse,
  CohortParticipant,
  CohortParticipantPageResponse,
} from './cohort-participant.models';

describe('Cohort Participant Models & Helpers', () => {
  describe('formatRelativeTime', () => {
    const fixedNow = new Date('2026-10-04T12:00:00Z').getTime();

    it('returns "—" for null or undefined input', () => {
      expect(formatRelativeTime(null)).toBe('—');
      expect(formatRelativeTime(undefined)).toBe('—');
      expect(formatRelativeTime('')).toBe('—');
    });

    it('returns "—" for invalid dates', () => {
      expect(formatRelativeTime('invalid-date')).toBe('—');
    });

    it('returns "Recién" if timestamp is in the future', () => {
      const future = new Date(fixedNow + 10000).toISOString();
      expect(formatRelativeTime(future, fixedNow)).toBe('Recién');
    });

    it('formats less than a minute as "Hace instantes"', () => {
      const thirtySecAgo = new Date(fixedNow - 30 * 1000).toISOString();
      expect(formatRelativeTime(thirtySecAgo, fixedNow)).toBe('Hace instantes');
    });

    it('formats minutes correctly', () => {
      const oneMinAgo = new Date(fixedNow - 60 * 1000).toISOString();
      expect(formatRelativeTime(oneMinAgo, fixedNow)).toBe('Hace 1 minuto');

      const tenMinAgo = new Date(fixedNow - 10 * 60 * 1000).toISOString();
      expect(formatRelativeTime(tenMinAgo, fixedNow)).toBe('Hace 10 minutos');
    });

    it('formats hours correctly', () => {
      const oneHourAgo = new Date(fixedNow - 60 * 60 * 1000).toISOString();
      expect(formatRelativeTime(oneHourAgo, fixedNow)).toBe('Hace 1 hora');

      const fiveHoursAgo = new Date(fixedNow - 5 * 60 * 60 * 1000).toISOString();
      expect(formatRelativeTime(fiveHoursAgo, fixedNow)).toBe('Hace 5 horas');
    });

    it('formats days correctly', () => {
      const oneDayAgo = new Date(fixedNow - 24 * 60 * 60 * 1000).toISOString();
      expect(formatRelativeTime(oneDayAgo, fixedNow)).toBe('Hace 1 día');

      const threeDaysAgo = new Date(fixedNow - 3 * 24 * 60 * 60 * 1000).toISOString();
      expect(formatRelativeTime(threeDaysAgo, fixedNow)).toBe('Hace 3 días');
    });

    it('formats weeks correctly', () => {
      const twoWeeksAgo = new Date(fixedNow - 14 * 24 * 60 * 60 * 1000).toISOString();
      expect(formatRelativeTime(twoWeeksAgo, fixedNow)).toBe('Hace 2 semanas');
    });

    it('formats older than 4 weeks as date string', () => {
      const olderDate = new Date('2026-08-01T10:00:00Z').toISOString();
      const formatted = formatRelativeTime(olderDate, fixedNow);
      expect(formatted).toMatch(/\d{2}\/\d{2}\/\d{4}/);
    });
  });

  describe('getParticipantStatusBadge', () => {
    it('maps active/validated/confirmed/enrolled to green tone with "Activo" label', () => {
      expect(getParticipantStatusBadge('ACTIVE')).toEqual({ tone: 'green', label: 'Activo' });
      expect(getParticipantStatusBadge('VALIDATED')).toEqual({ tone: 'green', label: 'Activo' });
      expect(getParticipantStatusBadge('CONFIRMED')).toEqual({ tone: 'green', label: 'Activo' });
      expect(getParticipantStatusBadge('ENROLLED')).toEqual({ tone: 'green', label: 'Activo' });
    });

    it('maps pending/pending_review to gold tone with "Pendiente" label', () => {
      expect(getParticipantStatusBadge('PENDING')).toEqual({ tone: 'gold', label: 'Pendiente' });
      expect(getParticipantStatusBadge('PENDING_REVIEW')).toEqual({
        tone: 'gold',
        label: 'Pendiente',
      });
    });

    it('maps rejected/inactive/dropped to neutral tone', () => {
      expect(getParticipantStatusBadge('REJECTED')).toEqual({
        tone: 'neutral',
        label: 'Rechazado',
      });
      expect(getParticipantStatusBadge('INACTIVE')).toEqual({ tone: 'neutral', label: 'Inactivo' });
      expect(getParticipantStatusBadge('DROPPED')).toEqual({ tone: 'neutral', label: 'Inactivo' });
    });

    it('falls back gracefully on unknown status', () => {
      expect(getParticipantStatusBadge('CUSTOM_STATUS')).toEqual({
        tone: 'neutral',
        label: 'CUSTOM_STATUS',
      });
      expect(getParticipantStatusBadge(null)).toEqual({ tone: 'neutral', label: 'Desconocido' });
    });
  });

  describe('getParticipantRoleBadge', () => {
    it('returns appropriate tone and label for each role', () => {
      expect(getParticipantRoleBadge('PROFESSOR')).toEqual({ tone: 'cyan', label: 'Profesor' });
      expect(getParticipantRoleBadge('PROFESSOR_READ_ONLY')).toEqual({
        tone: 'cyan',
        label: 'Profesor (Lectura)',
      });
      expect(getParticipantRoleBadge('GESTOR')).toEqual({ tone: 'magenta', label: 'Gestor' });
      expect(getParticipantRoleBadge('STUDENT')).toEqual({ tone: 'neutral', label: 'Estudiante' });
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
