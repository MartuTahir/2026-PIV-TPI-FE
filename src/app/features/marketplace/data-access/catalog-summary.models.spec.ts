import { lastUpdatedLabel } from './catalog-summary.models';

describe('catalog summary labels', () => {
  describe('lastUpdatedLabel', () => {
    const today = new Date(2026, 9, 1, 9, 0);

    it('says today, yesterday or the days elapsed', () => {
      expect(lastUpdatedLabel('2026-10-01T23:10:00', today)).toBe('Actualizada hoy');
      expect(lastUpdatedLabel('2026-09-30T08:00:00', today)).toBe('Actualizada ayer');
      expect(lastUpdatedLabel('2026-09-21T08:00:00', today)).toBe('Actualizada hace 10 días');
    });

    it('shows the date when the change is a month old or more', () => {
      expect(lastUpdatedLabel('2026-08-15T08:00:00', today)).toBe('Actualizada el 15/08/2026');
    });

    it('returns an empty label without a valid timestamp', () => {
      expect(lastUpdatedLabel(null, today)).toBe('');
      expect(lastUpdatedLabel('ayer', today)).toBe('');
    });
  });
});
