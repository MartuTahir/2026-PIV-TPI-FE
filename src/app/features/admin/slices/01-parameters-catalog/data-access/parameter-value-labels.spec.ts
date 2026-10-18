import { humanizeEntryKey, ownValue, PARAMETER_VALUE_DISPLAY } from './parameter-value-labels';

describe('humanizeEntryKey', () => {
  it('should split a camelCase name into words', () => {
    expect(humanizeEntryKey('initialLives')).toBe('Initial lives');
  });

  it('should split snake_case and kebab-case names', () => {
    expect(humanizeEntryKey('max_lives')).toBe('Max lives');
    expect(humanizeEntryKey('max-lives')).toBe('Max lives');
  });

  it('should read level_N as a Spanish level label', () => {
    expect(humanizeEntryKey('level_6')).toBe('Nivel 6');
  });

  it('should capitalize a single lowercase word', () => {
    expect(humanizeEntryKey('easy')).toBe('Easy');
  });

  it('should return an empty text for an empty name', () => {
    expect(humanizeEntryKey('')).toBe('');
  });

  it('should collapse repeated separators', () => {
    expect(humanizeEntryKey('a__b')).toBe('A b');
  });
});

describe('ownValue', () => {
  it('should return the value of an own key', () => {
    expect(ownValue({ easy: 'Fácil' }, 'easy')).toBe('Fácil');
  });

  it('should return undefined for a missing key', () => {
    expect(ownValue({ easy: 'Fácil' }, 'hard')).toBeUndefined();
  });

  it('should not reach inherited members such as constructor', () => {
    expect(ownValue({ easy: 'Fácil' }, 'constructor')).toBeUndefined();
    expect(ownValue({ easy: 'Fácil' }, 'toString')).toBeUndefined();
  });
});

describe('PARAMETER_VALUE_DISPLAY', () => {
  it('should only describe keys of the PAR-01..24 catalog', () => {
    const outsideCatalog = Object.keys(PARAMETER_VALUE_DISPLAY).filter(
      key => !/^PAR-(0[1-9]|1\d|2[0-4])$/.test(key),
    );

    expect(outsideCatalog).toEqual([]);
  });

  it('should not describe PAR-21, which Backoffice does not seed', () => {
    expect('PAR-21' in PARAMETER_VALUE_DISPLAY).toBe(false);
  });

  it('should give every object parameter at least one entry label', () => {
    const withoutLabels = Object.entries(PARAMETER_VALUE_DISPLAY)
      .filter(([, display]) => display.entryLabels && Object.keys(display.entryLabels).length === 0)
      .map(([key]) => key);

    expect(withoutLabels).toEqual([]);
  });
});
