import {
  formatRelativeTime,
  getParticipantRoleBadge,
  getParticipantStatusBadge,
  toCohortParticipantsPaginatedResponse,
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
});
