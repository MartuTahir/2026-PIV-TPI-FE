import { formatPercent, formatUsd, isValidUsdAmount, percentOf } from './decimal-usd';

describe('decimal-usd', () => {
  describe('isValidUsdAmount', () => {
    it('accepts whole amounts and amounts with up to four decimals', () => {
      expect(isValidUsdAmount('0')).toBe(true);
      expect(isValidUsdAmount('20')).toBe(true);
      expect(isValidUsdAmount('20.5')).toBe(true);
      expect(isValidUsdAmount('16.7500')).toBe(true);
    });

    it('ignores surrounding blanks', () => {
      expect(isValidUsdAmount(' 16.75 ')).toBe(true);
    });

    it('rejects five decimals, the boundary the service refuses', () => {
      expect(isValidUsdAmount('16.75001')).toBe(false);
    });

    it('rejects negative, empty and unreadable amounts', () => {
      expect(isValidUsdAmount('-1')).toBe(false);
      expect(isValidUsdAmount('')).toBe(false);
      expect(isValidUsdAmount('   ')).toBe(false);
      expect(isValidUsdAmount('1,50')).toBe(false);
      expect(isValidUsdAmount('1.')).toBe(false);
      expect(isValidUsdAmount('.5')).toBe(false);
      expect(isValidUsdAmount('abc')).toBe(false);
    });
  });

  describe('formatUsd', () => {
    it('keeps two decimals and drops only the trailing zeros after them', () => {
      expect(formatUsd('16.7500', 'en')).toBe('US$ 16.75');
      expect(formatUsd('20', 'en')).toBe('US$ 20.00');
    });

    it('keeps every significant decimal up to the four the service sends', () => {
      expect(formatUsd('0.0103', 'en')).toBe('US$ 0.0103');
      expect(formatUsd('0.0100', 'en')).toBe('US$ 0.01');
    });

    it('groups thousands and uses the separators of the locale without rounding', () => {
      expect(formatUsd('1234567.8912', 'en')).toBe('US$ 1,234,567.8912');
      expect(formatUsd('1234567.8912', 'es-AR')).toBe('US$ 1.234.567,8912');
    });

    it('keeps the sign of a negative remaining amount', () => {
      expect(formatUsd('-3.2500', 'en')).toBe('-US$ 3.25');
    });

    it('returns an amount it cannot read untouched instead of inventing a number', () => {
      expect(formatUsd('n/a', 'en')).toBe('n/a');
    });
  });

  describe('percentOf', () => {
    it('returns the share of the whole, for display only', () => {
      expect(percentOf('3.2500', '20.0000')).toBe(16.25);
    });

    it('returns null when the whole is zero, so nothing is divided by zero', () => {
      expect(percentOf('0.0000', '0.0000')).toBeNull();
    });

    it('returns null when an amount cannot be read', () => {
      expect(percentOf('abc', '20.0000')).toBeNull();
    });
  });

  describe('formatPercent', () => {
    it('writes the percentage with at most two decimals in the locale', () => {
      expect(formatPercent('25.00', 'en')).toBe('25 %');
      expect(formatPercent(16.255, 'es-AR')).toBe('16,26 %');
    });

    it('returns a dash when there is no percentage to show', () => {
      expect(formatPercent(null, 'en')).toBe('—');
      expect(formatPercent('abc', 'en')).toBe('—');
    });
  });
});
