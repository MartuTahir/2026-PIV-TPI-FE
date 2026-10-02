import {
  ProfileDetails,
  ProfileDetailsFormValue,
  buildProfileDetailsUpdate,
  containsHtml,
  normalizeText,
} from './profile-details.models';

const CURRENT: ProfileDetails = {
  country: 'AR',
  city: 'Córdoba',
  timeZone: 'America/Argentina/Cordoba',
  description: 'Estudiante de la TUP',
  emailVisibleToCourse: false,
  firstAccessAt: null,
  lastAccessAt: null,
};

const UNCHANGED: ProfileDetailsFormValue = {
  country: 'AR',
  city: 'Córdoba',
  timeZone: 'America/Argentina/Cordoba',
  description: 'Estudiante de la TUP',
  emailVisibleToCourse: false,
};

describe('profile details models', () => {
  describe('normalizeText', () => {
    it('trims and collapses runs of whitespace', () => {
      expect(normalizeText('  Villa   María \n Norte ')).toBe('Villa María Norte');
    });
  });

  describe('containsHtml', () => {
    it('detects tags, closing tags, comments and unterminated tags', () => {
      expect(containsHtml('<b>hola</b>')).toBe(true);
      expect(containsHtml('</div>')).toBe(true);
      expect(containsHtml('<!-- x -->')).toBe(true);
      expect(containsHtml('<img src=x onerror=alert(1)')).toBe(true);
    });

    it('accepts angle brackets that do not open a tag', () => {
      expect(containsHtml('I <3 Java')).toBe(false);
      expect(containsHtml('1 < 2 > 0')).toBe(false);
    });
  });

  describe('buildProfileDetailsUpdate', () => {
    it('returns null when nothing changed', () => {
      expect(buildProfileDetailsUpdate(CURRENT, UNCHANGED)).toBeNull();
    });

    it('ignores whitespace-only differences in text fields', () => {
      expect(buildProfileDetailsUpdate(CURRENT, { ...UNCHANGED, city: '  Córdoba ' })).toBeNull();
    });

    it('sends only the fields that changed', () => {
      const body = buildProfileDetailsUpdate(CURRENT, {
        ...UNCHANGED,
        country: 'UY',
        emailVisibleToCourse: true,
      });

      expect(body).toEqual({ country: 'UY', emailVisibleToCourse: true });
    });

    it('sends a blank string to clear city and description', () => {
      const body = buildProfileDetailsUpdate(CURRENT, { ...UNCHANGED, city: '', description: ' ' });

      expect(body).toEqual({ city: '', description: '' });
    });

    it('never sends an empty country or time zone (they cannot be cleared)', () => {
      const body = buildProfileDetailsUpdate(CURRENT, { ...UNCHANGED, country: '', timeZone: '' });

      expect(body).toBeNull();
    });

    it('treats a never-set profile as empty strings', () => {
      const empty: ProfileDetails = { ...CURRENT, country: null, city: null, description: null };

      const body = buildProfileDetailsUpdate(empty, {
        ...UNCHANGED,
        country: 'AR',
        city: 'Rosario',
        description: '',
      });

      expect(body).toEqual({ country: 'AR', city: 'Rosario' });
    });
  });
});
