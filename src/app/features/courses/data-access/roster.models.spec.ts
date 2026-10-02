import {
  CohortRosterPageResponse,
  RosterStudent,
  toCohortRosterPaginatedResponse,
} from './roster.models';

describe('roster.models', () => {
  const students: RosterStudent[] = [
    {
      studentNumber: '11999',
      firstName: 'Patricia',
      lastName: 'Gonzalez',
      institutionalEmail: 'pgonzalez@academia.utn.edu.ar',
    },
    {
      studentNumber: '11998',
      firstName: 'Mariana',
      lastName: 'Rodriguez',
      institutionalEmail: 'mrodriguez@academia.utn.edu.ar',
    },
  ];

  describe('toCohortRosterPaginatedResponse', () => {
    it('adapts a complete paginated payload', () => {
      const raw: CohortRosterPageResponse = {
        content: students,
        page: 1,
        size: 10,
        totalElements: 22,
        totalPages: 3,
      };

      const result = toCohortRosterPaginatedResponse(raw);

      expect(result.data.length).toBe(2);
      expect(result.data[0].studentNumber).toBe('11999');
      expect(result.data[0].institutionalEmail).toBe('pgonzalez@academia.utn.edu.ar');
      expect(result.data[1]).toEqual({
        studentNumber: '11998',
        firstName: 'Mariana',
        lastName: 'Rodriguez',
        institutionalEmail: 'mrodriguez@academia.utn.edu.ar',
      });
      expect(result.pagination).toEqual({
        page: 1,
        pageSize: 10,
        totalItems: 22,
        totalPages: 3,
      });
      expect(result.success).toBe(true);
      expect(typeof result.timestamp).toBe('string');
    });

    it('provides safe defaults when the raw response is undefined', () => {
      const result = toCohortRosterPaginatedResponse(undefined);

      expect(result.data).toEqual([]);
      expect(result.pagination.page).toBe(0);
      expect(result.pagination.pageSize).toBe(10);
      expect(result.pagination.totalItems).toBe(0);
      expect(result.pagination.totalPages).toBe(0);
    });

    it('derives totalItems and totalPages from content when metadata is missing', () => {
      const raw = {
        content: students,
        page: 0,
        size: 10,
      } as unknown as CohortRosterPageResponse;

      const result = toCohortRosterPaginatedResponse(raw);

      expect(result.pagination.totalItems).toBe(2);
      expect(result.pagination.totalPages).toBe(1);
    });
  });
});
