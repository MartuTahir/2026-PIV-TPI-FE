import { describe, expect, it } from 'vitest';

import {
  NO_FILTERS,
  ReportTableFilters,
  ReportTableRow,
  activeFilterCount,
  activeRangeCount,
  distinctValues,
  normalizeText,
  parseBound,
  rowMatches,
} from './report-table-filter';

function row(course: string, week: string, approval: number | null): ReportTableRow {
  return {
    cells: { COURSE: course, WEEK: week, APPROVAL_RATE: approval ?? '—' },
    dimensions: { COURSE: course, WEEK: week },
    values: { APPROVAL_RATE: approval },
    haystack: normalizeText(`${course} ${week}`),
  };
}

const ROWS = [
  row('Programación I', '2026-W01', 61),
  row('Bases de Datos', '2026-W02', 80),
  row('Programación II', '2026-W02', null),
];

const filters = (patch: Partial<ReportTableFilters>): ReportTableFilters => ({
  ...NO_FILTERS,
  ...patch,
});

const matching = (patch: Partial<ReportTableFilters>): string[] =>
  ROWS.filter(candidate => rowMatches(candidate, filters(patch))).map(
    candidate => candidate.dimensions['COURSE'],
  );

describe('normalizeText', () => {
  it('lowercasesAndDropsAccents', () => {
    expect(normalizeText('  Programación I ')).toBe('programacion i');
  });
});

describe('parseBound', () => {
  it.each([
    ['', null],
    ['  ', null],
    ['abc', null],
    ['70', 70],
    ['82,5', 82.5],
    [' 3.5 ', 3.5],
    ['0', 0],
  ])('reads "%s" as %s', (text, expected) => {
    expect(parseBound(text)).toBe(expected);
  });
});

describe('rowMatches', () => {
  it('noFilters_everyRowPasses', () => {
    expect(matching({})).toEqual(['Programación I', 'Bases de Datos', 'Programación II']);
  });

  it('search_ignoresCaseAndAccentsAndReadsEveryDimension', () => {
    expect(matching({ query: 'PROGRAMACION' })).toEqual(['Programación I', 'Programación II']);
    expect(matching({ query: 'w02' })).toEqual(['Bases de Datos', 'Programación II']);
  });

  it('dimensionFilter_keepsOnlyThatValue', () => {
    expect(matching({ dimensions: { WEEK: '2026-W02' } })).toEqual([
      'Bases de Datos',
      'Programación II',
    ]);
  });

  it('dimensionFilter_emptyChoiceMeansEveryValue', () => {
    expect(matching({ dimensions: { WEEK: '' } })).toHaveLength(3);
  });

  it('range_keepsTheValuesBetweenTheBounds', () => {
    expect(matching({ ranges: { APPROVAL_RATE: { min: '70', max: '' } } })).toEqual([
      'Bases de Datos',
    ]);
    expect(matching({ ranges: { APPROVAL_RATE: { min: '', max: '70' } } })).toEqual([
      'Programación I',
    ]);
    expect(matching({ ranges: { APPROVAL_RATE: { min: '61', max: '80' } } })).toEqual([
      'Programación I',
      'Bases de Datos',
    ]);
  });

  it('range_dropsTheRowsWithoutAValue', () => {
    expect(matching({ ranges: { APPROVAL_RATE: { min: '0', max: '' } } })).not.toContain(
      'Programación II',
    );
  });

  it('range_withoutANumberAsBound_isIgnored', () => {
    expect(matching({ ranges: { APPROVAL_RATE: { min: 'x', max: ' ' } } })).toHaveLength(3);
  });

  it('allTogether_narrowTheRows', () => {
    expect(
      matching({
        query: 'programacion',
        dimensions: { WEEK: '2026-W01' },
        ranges: { APPROVAL_RATE: { min: '60', max: '' } },
      }),
    ).toEqual(['Programación I']);
  });
});

describe('activeFilterCount', () => {
  it('nothing_isZero', () => {
    expect(activeFilterCount(NO_FILTERS)).toBe(0);
  });

  it('countsTheSearchEachChosenDimensionAndEachMetricWithABound', () => {
    const active = filters({
      query: 'prog',
      dimensions: { COURSE: 'Bases de Datos', WEEK: '' },
      ranges: {
        APPROVAL_RATE: { min: '10', max: '' },
        FAILURE_RATE: { min: '', max: '' },
      },
    });

    expect(activeFilterCount(active)).toBe(3);
    expect(activeRangeCount(active)).toBe(1);
  });

  it('aSearchOfBlanks_doesNotCount', () => {
    expect(activeFilterCount(filters({ query: '   ' }))).toBe(0);
  });
});

describe('distinctValues', () => {
  it('listsEachTextOnceSorted', () => {
    expect(distinctValues(ROWS, 'WEEK', 'es')).toEqual(['2026-W01', '2026-W02']);
    expect(distinctValues(ROWS, 'COURSE', 'es')).toEqual([
      'Bases de Datos',
      'Programación I',
      'Programación II',
    ]);
  });

  it('sortsNumbersByTheirValue', () => {
    const weeks = ['W10', 'W2', 'W1'].map(week => row('c', week, 1));

    expect(distinctValues(weeks, 'WEEK', 'es')).toEqual(['W1', 'W2', 'W10']);
  });

  it('aDimensionTheRowsLack_isEmpty', () => {
    expect(distinctValues(ROWS, 'CHALLENGE', 'es')).toEqual([]);
  });
});
