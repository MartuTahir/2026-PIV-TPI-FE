import { englishI18n, spanishI18n } from '../../../core/i18n/i18n-testing';
import {
  PROFILE_TIME_ZONES,
  gmtOffset,
  timeZoneLabel,
  timeZoneOptions,
} from './profile-details.options';

/** A winter day in the southern hemisphere and a summer one in the northern. */
const JULY = new Date('2026-07-01T12:00:00Z');
const JANUARY = new Date('2026-01-15T12:00:00Z');

describe('profile time zones', () => {
  describe('gmtOffset', () => {
    it('reads a fixed offset as GMT-03:00', () => {
      expect(gmtOffset('America/Argentina/Cordoba', JULY)).toBe('GMT-03:00');
    });

    it('follows daylight saving time: Madrid is +01:00 in winter and +02:00 in summer', () => {
      expect(gmtOffset('Europe/Madrid', JANUARY)).toBe('GMT+01:00');
      expect(gmtOffset('Europe/Madrid', JULY)).toBe('GMT+02:00');
    });

    it('writes a zero offset as GMT+00:00 instead of a bare GMT', () => {
      expect(gmtOffset('UTC', JULY)).toBe('GMT+00:00');
    });

    it('answers null for a zone the browser does not know', () => {
      expect(gmtOffset('Mars/Olympus_Mons', JULY)).toBeNull();
    });
  });

  describe('timeZoneLabel', () => {
    it('puts the GMT offset first and the name after it', () => {
      expect(timeZoneLabel('America/Argentina/Cordoba', spanishI18n(), JULY)).toBe(
        'GMT-03:00 · Argentina',
      );
      expect(timeZoneLabel('America/Santiago', spanishI18n(), JULY)).toBe(
        'GMT-04:00 · Chile (Santiago)',
      );
    });

    it('names the zone in the language of the page', () => {
      expect(timeZoneLabel('America/Sao_Paulo', spanishI18n(), JULY)).toBe(
        'GMT-03:00 · Brasil (São Paulo)',
      );
      expect(timeZoneLabel('America/Sao_Paulo', englishI18n(), JULY)).toBe(
        'GMT-03:00 · Brazil (São Paulo)',
      );
    });

    it('names the zones that were added after the first list, in both languages', () => {
      expect(timeZoneLabel('America/Guayaquil', spanishI18n(), JULY)).toBe(
        'GMT-05:00 · Ecuador (Guayaquil)',
      );
      expect(timeZoneLabel('America/Costa_Rica', spanishI18n(), JULY)).toBe(
        'GMT-06:00 · Costa Rica',
      );
      expect(timeZoneLabel('America/Caracas', englishI18n(), JULY)).toBe(
        'GMT-04:00 · Venezuela (Caracas)',
      );
      expect(timeZoneLabel('America/New_York', spanishI18n(), JULY)).toBe(
        'GMT-04:00 · EE. UU. (este)',
      );
      expect(timeZoneLabel('America/Los_Angeles', englishI18n(), JULY)).toBe(
        'GMT-07:00 · United States (West)',
      );
    });

    it('tells the Canary Islands apart from mainland Spain, one hour behind', () => {
      expect(timeZoneLabel('Atlantic/Canary', spanishI18n(), JANUARY)).toBe(
        'GMT+00:00 · España (Canarias)',
      );
      expect(timeZoneLabel('Atlantic/Canary', englishI18n(), JULY)).toBe(
        'GMT+01:00 · Spain (Canary Islands)',
      );
      expect(timeZoneLabel('Europe/Madrid', spanishI18n(), JANUARY)).toBe(
        'GMT+01:00 · España (Madrid)',
      );
    });

    it('shows the id of a zone that is not offered, so a saved value never turns blank', () => {
      expect(timeZoneLabel('America/Argentina/Salta', spanishI18n(), JULY)).toBe(
        'GMT-03:00 · America/Argentina/Salta',
      );
    });

    it('shows only the id when the browser does not know the zone', () => {
      expect(timeZoneLabel('Mars/Olympus_Mons', spanishI18n(), JULY)).toBe('Mars/Olympus Mons');
    });
  });

  describe('timeZoneOptions', () => {
    it('offers the short list, in order, and nothing else', () => {
      const options = timeZoneOptions(null, spanishI18n());

      expect(options.map(option => option.value)).toEqual([...PROFILE_TIME_ZONES]);
      expect(options.length).toBe(16);
      expect(options[0]?.label).toMatch(/^GMT-03:00 · Argentina$/);
    });

    it('gives every offered zone a name, none falls back to its id', () => {
      for (const option of timeZoneOptions(null, spanishI18n())) {
        expect(option.label).not.toContain('/');
      }
    });

    it('does not repeat a stored zone that is already offered', () => {
      const options = timeZoneOptions('America/Lima', spanishI18n());

      expect(options.filter(option => option.value === 'America/Lima').length).toBe(1);
      expect(options.length).toBe(PROFILE_TIME_ZONES.length);
    });

    it('keeps a stored zone that is not offered, last, so it never shows blank', () => {
      const options = timeZoneOptions('America/Argentina/Salta', spanishI18n());

      expect(options.length).toBe(PROFILE_TIME_ZONES.length + 1);
      expect(options.at(-1)?.value).toBe('America/Argentina/Salta');
    });
  });
});
