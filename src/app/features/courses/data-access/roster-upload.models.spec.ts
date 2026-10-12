import { INSTITUTIONAL_EMAIL_PATTERN, isValidInstitutionalEmail } from './roster-upload.models';

describe('roster-upload.models', () => {
  describe('isValidInstitutionalEmail', () => {
    it('accepts a well formed institutional address', () => {
      expect(isValidInstitutionalEmail('nombre.apellido@academia.utn.edu.ar')).toBe(true);
    });

    it('trims surrounding whitespace before validating', () => {
      expect(isValidInstitutionalEmail('  alumno@utn.edu.ar  ')).toBe(true);
    });

    it('rejects an address without a domain', () => {
      expect(isValidInstitutionalEmail('alumno@')).toBe(false);
    });

    it('rejects an address without a local part', () => {
      expect(isValidInstitutionalEmail('@utn.edu.ar')).toBe(false);
    });

    it('rejects an address without an at sign', () => {
      expect(isValidInstitutionalEmail('alumno.utn.edu.ar')).toBe(false);
    });

    it('rejects an address with embedded whitespace', () => {
      expect(isValidInstitutionalEmail('alumno @utn.edu.ar')).toBe(false);
    });

    it('rejects an empty string', () => {
      expect(isValidInstitutionalEmail('')).toBe(false);
      expect(isValidInstitutionalEmail('   ')).toBe(false);
    });

    it('rejects a string that is not an address at all', () => {
      expect(isValidInstitutionalEmail('no soy un email')).toBe(false);
    });
  });

  describe('INSTITUTIONAL_EMAIL_PATTERN', () => {
    it('is anchored so it cannot match a substring of a larger string', () => {
      expect(INSTITUTIONAL_EMAIL_PATTERN.test('prefix alumno@utn.edu.ar suffix')).toBe(false);
    });
  });
});
