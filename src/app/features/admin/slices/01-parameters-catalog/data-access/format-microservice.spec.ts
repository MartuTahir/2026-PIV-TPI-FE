import { describe, expect, it } from 'vitest';
import { formatMicroserviceName, formatMicroserviceList } from './format-microservice';

describe('formatMicroserviceName', () => {
  it('returns empty string for empty input', () => {
    expect(formatMicroserviceName('')).toBe('');
  });

  it('formats short team codes', () => {
    expect(formatMicroserviceName('T03')).toBe('Desafíos de Código (T03)');
    expect(formatMicroserviceName('T08')).toBe('Banco y Vidas (T08)');
    expect(formatMicroserviceName('T12')).toBe('Backoffice y Gobernanza (T12)');
  });

  it('formats full enum codes', () => {
    expect(formatMicroserviceName('T03_CHALLENGES')).toBe('Desafíos de Código (T03)');
    expect(formatMicroserviceName('T07_LLM')).toBe('Evaluación IA y Feedback (T07)');
    expect(formatMicroserviceName('T01_USERS')).toBe('Usuarios y Autenticación (T01)');
  });

  it('handles unknown codes gracefully', () => {
    expect(formatMicroserviceName('CUSTOM_SERVICE')).toBe('CUSTOM_SERVICE');
  });

  it('uses translator when provided', () => {
    const mockTranslate = (key: string): string =>
      key === 'admin.backoffice.parameters.create.services.t03' ? 'Desafíos de Código' : key;
    expect(formatMicroserviceName('T03_CHALLENGES', mockTranslate)).toBe(
      'Desafíos de Código (T03)',
    );
  });
});

describe('formatMicroserviceList', () => {
  it('deduplicates codes for the same team', () => {
    const list = ['T03_CHALLENGES', 'T03', 'T08_ACCOUNTING'];
    const formatted = formatMicroserviceList(list);
    expect(formatted).toEqual(['Desafíos de Código (T03)', 'Banco y Vidas (T08)']);
  });

  it('handles empty or blank lists', () => {
    expect(formatMicroserviceList([])).toEqual([]);
    expect(formatMicroserviceList(['', '   '])).toEqual([]);
  });
});
