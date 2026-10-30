import {
  MAX_PERIOD_WEEKS,
  defaultDashboardFilters,
  filtersFromQuery,
  filtersToQuery,
  periodProblem,
  sameDashboardFilters,
} from './cohort-dashboard-filters';

/** A Tuesday: the current ISO week started on Monday 2026-10-26. */
const TODAY = '2026-10-27';

describe('defaultDashboardFilters', () => {
  it('defaultDashboardFilters_today_isTheWholeCohortAndTheLastTwelveIsoWeeks', () => {
    // GIVEN / WHEN
    const filters = defaultDashboardFilters(TODAY);

    // THEN: from the Monday eleven weeks before the current one, up to today
    expect(filters).toEqual({ studentId: '', from: '2026-08-10', to: '2026-10-27' });
  });

  it('defaultDashboardFilters_default_isAValidPeriod', () => {
    // GIVEN
    const { from, to } = defaultDashboardFilters(TODAY);

    // WHEN / THEN
    expect(periodProblem(from, to, TODAY)).toBeNull();
  });
});

describe('periodProblem', () => {
  it('periodProblem_sameDay_isValid', () => {
    // GIVEN / WHEN / THEN
    expect(periodProblem(TODAY, TODAY, TODAY)).toBeNull();
  });

  it('periodProblem_emptyOrIncompleteDate_isIncomplete', () => {
    // GIVEN / WHEN / THEN: the kit date field leaves the value empty until the date is complete
    expect(periodProblem('', TODAY, TODAY)).toBe('incomplete');
    expect(periodProblem('2026-10-01', '', TODAY)).toBe('incomplete');
    expect(periodProblem('2026-10', TODAY, TODAY)).toBe('incomplete');
  });

  it('periodProblem_dateThatDoesNotExist_isIncomplete', () => {
    // GIVEN / WHEN / THEN
    expect(periodProblem('2026-02-30', TODAY, TODAY)).toBe('incomplete');
  });

  it('periodProblem_fromAfterTo_isInverted', () => {
    // GIVEN / WHEN / THEN
    expect(periodProblem('2026-10-20', '2026-10-19', TODAY)).toBe('inverted');
  });

  it('periodProblem_endAfterToday_isFuture', () => {
    // GIVEN / WHEN / THEN
    expect(periodProblem('2026-10-01', '2026-10-28', TODAY)).toBe('future');
  });

  it('periodProblem_startAfterToday_isFutureEvenWhenAlsoInverted', () => {
    // GIVEN / WHEN / THEN: the future is the first thing to fix
    expect(periodProblem('2026-11-02', '2026-10-27', TODAY)).toBe('future');
  });

  it('periodProblem_exactlyFiftyThreeWeeks_isValid', () => {
    // GIVEN: Roadmap refuses only a start before `to` minus 53 weeks
    const to = '2026-10-27';
    const from = '2025-10-21';

    // WHEN / THEN
    expect(MAX_PERIOD_WEEKS).toBe(53);
    expect(periodProblem(from, to, TODAY)).toBeNull();
  });

  it('periodProblem_oneDayOverFiftyThreeWeeks_isTooLong', () => {
    // GIVEN / WHEN / THEN
    expect(periodProblem('2025-10-20', '2026-10-27', TODAY)).toBe('tooLong');
  });

  it('periodProblem_acrossAYearChange_countsCalendarDays', () => {
    // GIVEN / WHEN / THEN
    expect(periodProblem('2025-12-29', '2026-01-04', TODAY)).toBeNull();
  });
});

describe('filtersFromQuery', () => {
  it('filtersFromQuery_noParams_givesTheDefaults', () => {
    // GIVEN / WHEN / THEN
    expect(filtersFromQuery({}, TODAY)).toEqual(defaultDashboardFilters(TODAY));
  });

  it('filtersFromQuery_validParams_keepsThem', () => {
    // GIVEN / WHEN
    const filters = filtersFromQuery(
      { student: ' student-1 ', from: '2026-09-01', to: '2026-09-30' },
      TODAY,
    );

    // THEN
    expect(filters).toEqual({ studentId: 'student-1', from: '2026-09-01', to: '2026-09-30' });
  });

  it('filtersFromQuery_invalidPeriod_fallsBackToTheDefaultPeriodAndKeepsTheStudent', () => {
    // GIVEN / WHEN: a hand-written link with an inverted period
    const filters = filtersFromQuery(
      { student: 'student-1', from: '2026-09-30', to: '2026-09-01' },
      TODAY,
    );

    // THEN
    expect(filters).toEqual({ ...defaultDashboardFilters(TODAY), studentId: 'student-1' });
  });

  it('filtersFromQuery_onlyOneEnd_fallsBackToTheDefaultPeriod', () => {
    // GIVEN / WHEN / THEN
    expect(filtersFromQuery({ from: '2026-09-01' }, TODAY)).toEqual(defaultDashboardFilters(TODAY));
  });
});

describe('filtersToQuery', () => {
  it('filtersToQuery_defaults_removeEveryParam', () => {
    // GIVEN / WHEN / THEN
    expect(filtersToQuery(defaultDashboardFilters(TODAY), TODAY)).toEqual({
      student: null,
      from: null,
      to: null,
    });
  });

  it('filtersToQuery_studentWithTheDefaultPeriod_keepsOnlyTheStudent', () => {
    // GIVEN / WHEN / THEN
    expect(
      filtersToQuery({ ...defaultDashboardFilters(TODAY), studentId: 'student-1' }, TODAY),
    ).toEqual({ student: 'student-1', from: null, to: null });
  });

  it('filtersToQuery_customPeriod_writesBothEnds', () => {
    // GIVEN / WHEN / THEN
    expect(filtersToQuery({ studentId: '', from: '2026-09-01', to: '2026-09-30' }, TODAY)).toEqual({
      student: null,
      from: '2026-09-01',
      to: '2026-09-30',
    });
  });
});

describe('sameDashboardFilters', () => {
  it('sameDashboardFilters_sameValues_isTrue', () => {
    // GIVEN / WHEN / THEN
    expect(
      sameDashboardFilters(defaultDashboardFilters(TODAY), defaultDashboardFilters(TODAY)),
    ).toBe(true);
  });

  it('sameDashboardFilters_studentChosen_isFalse', () => {
    // GIVEN / WHEN / THEN
    expect(
      sameDashboardFilters(
        { ...defaultDashboardFilters(TODAY), studentId: 's' },
        defaultDashboardFilters(TODAY),
      ),
    ).toBe(false);
  });
});
