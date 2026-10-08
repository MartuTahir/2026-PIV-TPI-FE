import { normalizeSearch, salesNumberFormat } from './sales-summary.format';

describe('sales summary formatting', () => {
  it('groups thousands in Spanish, four-digit numbers included', () => {
    expect(salesNumberFormat('es').format(7150)).toBe('7.150');
    expect(salesNumberFormat('es').format(34130)).toBe('34.130');
  });

  it('groups thousands in English', () => {
    expect(salesNumberFormat('en').format(34130)).toBe('34,130');
  });

  it('normalizes case, accents and surrounding spaces for searching', () => {
    expect(normalizeSearch('  ReforZÁdo ')).toBe('reforzado');
    expect(normalizeSearch(null)).toBe('');
  });
});
