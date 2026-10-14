import { AI_DOMAINS, isAiDomain, normalizeConsumptionFilters } from './ai-consumption.models';

describe('ai-consumption.models', () => {
  it('lists the ten domains of the closed list, unattributed included', () => {
    expect(AI_DOMAINS.length).toBe(10);
    expect(AI_DOMAINS).toContain('unattributed');
  });

  it('recognizes every domain of the closed list', () => {
    for (const domain of AI_DOMAINS) {
      expect(isAiDomain(domain)).toBe(true);
    }
  });

  it('rejects a domain outside the list and values that are not text', () => {
    expect(isAiDomain('Tutor')).toBe(false);
    expect(isAiDomain('personalizedChallenge')).toBe(false);
    expect(isAiDomain('')).toBe(false);
    expect(isAiDomain(undefined)).toBe(false);
    expect(isAiDomain(3)).toBe(false);
  });

  describe('normalizeConsumptionFilters', () => {
    it('preserves valid date range when from <= to', () => {
      const filters = normalizeConsumptionFilters({
        from: '2026-04-01',
        to: '2026-04-30',
        includeNonAi: false,
      });
      expect(filters.from).toBe('2026-04-01');
      expect(filters.to).toBe('2026-04-30');
    });

    it('clamps to to from when from > to', () => {
      const filters = normalizeConsumptionFilters({
        from: '2026-04-30',
        to: '2026-04-01',
        includeNonAi: true,
      });
      expect(filters.from).toBe('2026-04-30');
      expect(filters.to).toBe('2026-04-30');
      expect(filters.includeNonAi).toBe(true);
    });

    it('handles undefined or partial dates without error', () => {
      const filtersFromOnly = normalizeConsumptionFilters({
        from: '2026-04-30',
        includeNonAi: false,
      });
      expect(filtersFromOnly.from).toBe('2026-04-30');
      expect(filtersFromOnly.to).toBeUndefined();

      const filtersToOnly = normalizeConsumptionFilters({
        to: '2026-04-01',
        includeNonAi: false,
      });
      expect(filtersToOnly.from).toBeUndefined();
      expect(filtersToOnly.to).toBe('2026-04-01');
    });
  });
});
