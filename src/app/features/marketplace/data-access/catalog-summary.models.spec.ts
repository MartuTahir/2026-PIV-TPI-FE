import { activeOffersLabel, inactiveOffersLabel, lastUpdatedLabel } from './catalog-summary.models';

describe('catalog summary labels', () => {
  describe('activeOffersLabel', () => {
    it('handles none, one and many offers', () => {
      expect(activeOffersLabel(0)).toBe('Sin ofertas publicadas');
      expect(activeOffersLabel(1)).toBe('1 oferta activa');
      expect(activeOffersLabel(4)).toBe('4 ofertas activas');
    });
  });

  describe('inactiveOffersLabel', () => {
    it('is empty without inactive offers and agrees in number otherwise', () => {
      expect(inactiveOffersLabel(0)).toBe('');
      expect(inactiveOffersLabel(1)).toBe('1 pausada o vencida');
      expect(inactiveOffersLabel(3)).toBe('3 pausadas o vencidas');
    });
  });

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
