import {
  formatParameterValueInput,
  parseParameterValueInput,
  validateParameterValue,
} from './parameter-value.validator';

describe('parseParameterValueInput', () => {
  it('parses a valid JSON number', () => {
    expect(parseParameterValueInput('5')).toEqual({ value: 5, error: '' });
  });

  it('parses a valid JSON object', () => {
    expect(parseParameterValueInput('{"easy":100}')).toEqual({
      value: { easy: 100 },
      error: '',
    });
  });

  it('rejects an empty input', () => {
    const result = parseParameterValueInput('   ');
    expect(result.error).toBe('El valor es obligatorio.');
  });

  it('rejects invalid JSON', () => {
    const result = parseParameterValueInput('{not json}');
    expect(result.error).toContain('JSON válido');
  });
});

describe('validateParameterValue', () => {
  it('rejects a null value for any key', () => {
    expect(validateParameterValue('PAR-13', null)).toContain('no puede ser nulo');
  });

  it('accepts a percentage within range (PAR-04/05/10/11)', () => {
    expect(validateParameterValue('PAR-05', 20)).toBe('');
  });

  it('accepts the percentage boundaries 0 and 100', () => {
    expect(validateParameterValue('PAR-04', 0)).toBe('');
    expect(validateParameterValue('PAR-04', 100)).toBe('');
  });

  it('rejects a percentage out of range', () => {
    expect(validateParameterValue('PAR-04', -1)).toContain('porcentaje entero entre 0 y 100');
    expect(validateParameterValue('PAR-04', 101)).toContain('porcentaje entero entre 0 y 100');
  });

  it('rejects a non-whole percentage, as the backend does', () => {
    expect(validateParameterValue('PAR-04', 50.5)).toContain('porcentaje entero entre 0 y 100');
  });

  it('validates PAR-19 (late delivery penalty) as a percentage', () => {
    expect(validateParameterValue('PAR-19', 30)).toBe('');
    expect(validateParameterValue('PAR-19', 101)).toContain('porcentaje entero entre 0 y 100');
  });

  const candidateRanges: readonly { key: string; min: number; max: number }[] = [
    { key: 'PAR-20', min: 1, max: 168 },
    { key: 'PAR-22', min: 1, max: 20 },
    { key: 'PAR-23', min: 1, max: 120 },
  ];

  for (const { key, min, max } of candidateRanges) {
    it(`accepts the boundaries of ${key} (${min}..${max})`, () => {
      expect(validateParameterValue(key, min)).toBe('');
      expect(validateParameterValue(key, max)).toBe('');
    });

    it(`rejects ${key} just outside its range (${min - 1} and ${max + 1})`, () => {
      expect(validateParameterValue(key, min - 1)).toContain(`entero entre ${min} y ${max}`);
      expect(validateParameterValue(key, max + 1)).toContain(`entero entre ${min} y ${max}`);
    });
  }

  it('rejects a candidate range value that is not whole or not numeric', () => {
    expect(validateParameterValue('PAR-23', 15.5)).toContain('entero entre 1 y 120');
    expect(validateParameterValue('PAR-23', '15')).toContain('debe ser numérico');
  });

  it('accepts a non-blank string for PAR-15 (periodic recalibration)', () => {
    expect(validateParameterValue('PAR-15', 'mensual')).toBe('');
  });

  it('rejects a blank or non-string value for PAR-15', () => {
    expect(validateParameterValue('PAR-15', '   ')).toContain('texto no vacío');
    expect(validateParameterValue('PAR-15', 30)).toContain('texto no vacío');
  });

  it('rejects a positive integer above the Java int range', () => {
    expect(validateParameterValue('PAR-18', 2_147_483_648)).toContain('entero mayor a 0');
  });

  it('rejects a non-numeric percentage, including a numeric string', () => {
    expect(validateParameterValue('PAR-04', '25')).toContain('debe ser numérico');
  });

  it('accepts a positive integer (PAR-08/13/16/17/18)', () => {
    expect(validateParameterValue('PAR-18', 5)).toBe('');
  });

  it('rejects a positive-integer key when the value is zero, negative or not whole', () => {
    expect(validateParameterValue('PAR-18', 0)).toContain('entero mayor a 0');
    expect(validateParameterValue('PAR-18', -5)).toContain('entero mayor a 0');
    expect(validateParameterValue('PAR-18', 2.5)).toContain('entero mayor a 0');
  });

  it('accepts a non-empty level curve as an array (PAR-09)', () => {
    expect(validateParameterValue('PAR-09', [{ level: 1, xp: 0 }])).toBe('');
  });

  it('accepts a non-empty level curve as a map (PAR-09)', () => {
    expect(validateParameterValue('PAR-09', { level_1: 0 })).toBe('');
  });

  it('rejects an empty level curve', () => {
    expect(validateParameterValue('PAR-09', [])).toContain('no puede estar vacía');
    expect(validateParameterValue('PAR-09', {})).toContain('no puede estar vacía');
  });

  it('rejects a level curve with the wrong shape', () => {
    expect(validateParameterValue('PAR-09', 'not-a-curve')).toContain('array o mapa de niveles');
  });

  it('accepts a non-empty composite object (PAR-01/02/14)', () => {
    expect(validateParameterValue('PAR-01', { easy: 100, medium: 250, hard: 500 })).toBe('');
  });

  it('rejects an empty composite object', () => {
    expect(validateParameterValue('PAR-01', {})).toContain('no puede estar vacía');
  });

  it('rejects a composite value that is not an object', () => {
    expect(validateParameterValue('PAR-01', 'not-an-object')).toContain('objeto JSON');
    expect(validateParameterValue('PAR-01', [1, 2])).toContain('objeto JSON');
  });

  it('accepts any well-formed value for a key with no specific rule', () => {
    expect(validateParameterValue('PAR-99', 'anything')).toBe('');
  });
});

describe('formatParameterValueInput', () => {
  it('formats a number as its JSON text', () => {
    expect(formatParameterValueInput(3)).toBe('3');
  });

  it('keeps the quotes of a string so it parses back', () => {
    const text = formatParameterValueInput('mensual');

    expect(text).toBe('"mensual"');
    expect(parseParameterValueInput(text)).toEqual({ value: 'mensual', error: '' });
  });

  it('pretty-prints an object and round-trips it', () => {
    const value = { easy: 100, medium: 250 };
    const text = formatParameterValueInput(value);

    expect(text).toBe('{\n  "easy": 100,\n  "medium": 250\n}');
    expect(parseParameterValueInput(text)).toEqual({ value, error: '' });
  });

  it('returns an empty text when there is no value', () => {
    expect(formatParameterValueInput(null)).toBe('');
    expect(formatParameterValueInput(undefined)).toBe('');
  });
});
