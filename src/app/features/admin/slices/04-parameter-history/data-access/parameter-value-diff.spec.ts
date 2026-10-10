import { buildValueDiff } from './parameter-value-diff';

describe('buildValueDiff', () => {
  it('should list only the options whose value changed, with their unit', () => {
    const diff = buildValueDiff(
      'PAR-01',
      { easy: 10000, medium: 250, hard: 500 },
      { easy: 100, medium: 250, hard: 500 },
    );

    expect(diff?.changes).toEqual([{ label: 'Fácil', before: '10.000 XP', after: '100 XP' }]);
    expect(diff?.unchanged).toEqual(['Medio', 'Difícil']);
  });

  it('should follow the order of the label dictionary', () => {
    const diff = buildValueDiff(
      'PAR-01',
      { hard: 1, easy: 1, medium: 1 },
      { hard: 2, easy: 2, medium: 2 },
    );

    expect(diff?.changes.map(change => change.label)).toEqual(['Fácil', 'Medio', 'Difícil']);
  });

  it('should compare single values as one row called Valor', () => {
    expect(buildValueDiff('PAR-04', 15, 20)).toEqual({
      changes: [{ label: 'Valor', before: '±15 %', after: '±20 %' }],
      unchanged: [],
    });
  });

  it('should show every option as new for the first version', () => {
    const diff = buildValueDiff('PAR-01', undefined, { easy: 100, medium: 250 });

    expect(diff?.changes).toEqual([
      { label: 'Fácil', before: null, after: '100 XP' },
      { label: 'Medio', before: null, after: '250 XP' },
    ]);
    expect(diff?.unchanged).toEqual([]);
  });

  it('should show an added option without a value before and a removed one without a value after', () => {
    const diff = buildValueDiff('PAR-01', { easy: 100, hard: 500 }, { easy: 100, medium: 250 });

    expect(diff?.changes).toEqual([
      { label: 'Medio', before: null, after: '250 XP' },
      { label: 'Difícil', before: '500 XP', after: null },
    ]);
  });

  it('should return null for a shape it cannot compare', () => {
    expect(buildValueDiff('PAR-99', { limits: { daily: 3 } }, { limits: { daily: 4 } })).toBeNull();
  });
});
