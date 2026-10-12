import { spanishI18n } from '../../../core/i18n/i18n-testing';
import { normalizeSearch, offerDisplayName, salesNumberFormat } from './sales-summary.format';

const i18n = spanishI18n();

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

  it('turns an item type code into its Spanish name and leaves a custom name alone', () => {
    expect(offerDisplayName(i18n, 'SHIELD')).toBe('Escudo');
    expect(offerDisplayName(i18n, 'Escudo Arcano')).toBe('Escudo Arcano');
  });
});
