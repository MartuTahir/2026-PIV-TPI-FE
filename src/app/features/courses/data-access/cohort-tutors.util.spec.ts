import { extractTutorsList, isTutorCurrentUser } from './cohort-tutors.util';

describe('cohort-tutors.util', () => {
  const currentUser = {
    id: 'user-1',
    email: 'ana@frc.utn.edu.ar',
    firstName: 'Ana',
    lastName: 'Gomez',
  };

  describe('isTutorCurrentUser', () => {
    it('returns false when currentUser is null or undefined', () => {
      expect(isTutorCurrentUser({ name: 'Ana Gomez' }, null)).toBe(false);
      expect(isTutorCurrentUser({ name: 'Ana Gomez' }, undefined)).toBe(false);
    });

    it('matches by ID', () => {
      expect(isTutorCurrentUser({ id: 'user-1', name: 'Other Name' }, currentUser)).toBe(true);
      expect(isTutorCurrentUser({ id: 'user-2', name: 'Other Name' }, currentUser)).toBe(false);
    });

    it('matches by institutional email ignoring case and spaces', () => {
      expect(isTutorCurrentUser({ email: ' ANA@FRC.UTN.EDU.AR ' }, currentUser)).toBe(true);
      expect(isTutorCurrentUser({ email: 'other@frc.utn.edu.ar' }, currentUser)).toBe(false);
    });

    it('matches by full name ignoring case and spaces', () => {
      expect(isTutorCurrentUser({ name: 'Ana Gomez' }, currentUser)).toBe(true);
      expect(isTutorCurrentUser({ name: ' ana gomez ' }, currentUser)).toBe(true);
      expect(isTutorCurrentUser({ name: 'Juan Perez' }, currentUser)).toBe(false);
    });
  });

  describe('extractTutorsList', () => {
    it('returns empty array when professors setting is missing or empty', () => {
      expect(extractTutorsList(null, currentUser)).toEqual([]);
      expect(extractTutorsList({}, currentUser)).toEqual([]);
      expect(extractTutorsList({ professors: [] }, currentUser)).toEqual([]);
    });

    it('parses structured object professors and identifies current user', () => {
      const settings = {
        professors: [
          { id: 'user-1', name: 'Ana Gomez', role: 'Titular', email: 'ana@frc.utn.edu.ar' },
          { id: 'user-2', name: 'Carlos Diaz', role: 'Adjunto' },
        ],
      };

      const result = extractTutorsList(settings, currentUser);
      expect(result).toEqual([
        {
          id: 'user-1',
          name: 'Ana Gomez',
          email: 'ana@frc.utn.edu.ar',
          role: 'Titular',
          isCurrentUser: true,
        },
        {
          id: 'user-2',
          name: 'Carlos Diaz',
          email: undefined,
          role: 'Adjunto',
          isCurrentUser: false,
        },
      ]);
    });

    it('parses plain string professors', () => {
      const settings = {
        professors: ['Ana Gomez', 'Profesor X'],
      };

      const result = extractTutorsList(settings, currentUser);
      expect(result).toEqual([
        { id: 'Ana Gomez', name: 'Ana Gomez', isCurrentUser: true },
        { id: 'Profesor X', name: 'Profesor X', isCurrentUser: false },
      ]);
    });
  });
});
