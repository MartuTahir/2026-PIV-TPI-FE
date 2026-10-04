import { HttpErrorResponse } from '@angular/common/http';

import { RiskLevel, StudentActivitySummary } from '../../../data-access/reports.models';

import { TeacherPanel } from './teacher-panel.models';
import {
  NO_ACTIVITY_LABEL,
  NO_FACTORS_LABEL,
  RISK_NOT_COMPUTED_LABEL,
  STUDENT_COLUMNS,
  activityText,
  describePanelFailure,
  riskFilterOptions,
  riskText,
  toRiskFilter,
  toStudentRows,
} from './teacher-panel.view';

const student = (overrides: Partial<StudentActivitySummary> = {}): StudentActivitySummary => ({
  courseId: 'CURS-1',
  studentId: '3f2b1c9a-7d4e-4b8a-9c1d-0e5f6a7b8c9d',
  lastActivityAt: '2026-10-01T10:00:00-03:00',
  attempts: 10,
  passed: 4,
  failed: 6,
  livesExhausted: 2,
  riskLevel: 'RED',
  riskFactors: 'FAILURE_RATE_GT_60,LIVES_EXHAUSTED',
  riskComputedAt: '2026-10-02T10:00:00-03:00',
  previousRiskLevel: 'YELLOW',
  ...overrides,
});

describe('riskText', () => {
  it('riskText_red_hasTheSemaphoreAndTheWords', () => {
    // GIVEN / WHEN / THEN: color and text together, never the color alone
    expect(riskText('RED')).toBe('🔴 Riesgo alto');
  });

  it('riskText_yellow_hasTheSemaphoreAndTheWords', () => {
    // GIVEN / WHEN / THEN
    expect(riskText('YELLOW')).toBe('🟡 Riesgo medio');
  });

  it('riskText_green_hasTheSemaphoreAndTheWords', () => {
    // GIVEN / WHEN / THEN
    expect(riskText('GREEN')).toBe('🟢 Riesgo bajo');
  });

  it('riskText_levelTheScreenDoesNotKnow_saysTheRiskIsNotComputed', () => {
    // GIVEN: a level a future backend adds must not print "undefined"
    // WHEN / THEN
    expect(riskText('CRITICAL' as unknown as RiskLevel)).toBe(RISK_NOT_COMPUTED_LABEL);
  });

  it('riskText_null_saysTheRiskIsNotComputed', () => {
    // GIVEN / WHEN / THEN
    expect(riskText(null)).toBe(RISK_NOT_COMPUTED_LABEL);
  });
});

describe('activityText', () => {
  it('activityText_null_saysThereIsNoActivity', () => {
    // GIVEN / WHEN / THEN
    expect(activityText(null)).toBe(NO_ACTIVITY_LABEL);
  });

  it('activityText_unreadableInstant_isShownAsItArrivedInsteadOfThrowing', () => {
    // GIVEN: formatDate throws on a value it cannot turn into a date
    // WHEN / THEN
    expect(activityText('not-a-date')).toBe('not-a-date');
  });

  it('activityText_emptyString_saysThereIsNoActivity', () => {
    // GIVEN / WHEN / THEN
    expect(activityText('')).toBe(NO_ACTIVITY_LABEL);
  });

  it('activityText_instantWithMicroseconds_isFormatted', () => {
    // GIVEN: OffsetDateTime of the backend can carry six fractional digits
    // WHEN
    const text = activityText('2026-10-01T10:05:00.123456-03:00');

    // THEN
    expect(text).toMatch(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
  });

  it('activityText_instant_isDayMonthYearAndTime', () => {
    // GIVEN / WHEN
    const text = activityText('2026-10-01T10:05:00-03:00');

    // THEN: the exact hour depends on the time zone of the machine running the test
    expect(text).toMatch(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
  });
});

describe('toStudentRows', () => {
  it('toStudentRows_oneStudent_buildsEveryColumnOfTheTable', () => {
    // GIVEN
    const students = [student()];

    // WHEN
    const [row] = toStudentRows(students);

    // THEN
    expect(Object.keys(row)).toEqual(STUDENT_COLUMNS.map(column => column.key));
    expect(row['student']).toBe('3f2b1c9a-7d4e-4b8a-9c1d-0e5f6a7b8c9d');
    expect(row['risk']).toBe('🔴 Riesgo alto');
    expect(row['trend']).toBe('Empeoró');
    expect(row['attempts']).toBe(10);
    expect(row['passed']).toBe(4);
    expect(row['failed']).toBe(6);
    expect(row['livesExhausted']).toBe(2);
    expect(row['factors']).toBe('Más del 60 % de intentos fallidos; Se quedó sin vidas');
  });

  it('toStudentRows_studentWithoutFactors_showsADash', () => {
    // GIVEN
    const students = [student({ riskFactors: null })];

    // WHEN
    const [row] = toStudentRows(students);

    // THEN
    expect(row['factors']).toBe(NO_FACTORS_LABEL);
  });

  it('toStudentRows_studentWithoutRiskOrActivity_usesTheEmptyTexts', () => {
    // GIVEN
    const students = [student({ riskLevel: null, previousRiskLevel: null, lastActivityAt: null })];

    // WHEN
    const [row] = toStudentRows(students);

    // THEN
    expect(row['risk']).toBe(RISK_NOT_COMPUTED_LABEL);
    expect(row['trend']).toBe('Sin referencia previa');
    expect(row['lastActivity']).toBe(NO_ACTIVITY_LABEL);
  });

  it('toStudentRows_severalStudents_keepsTheGivenOrder', () => {
    // GIVEN
    const students = [student({ studentId: 'bbbbbbbb' }), student({ studentId: 'aaaaaaaa' })];

    // WHEN
    const rows = toStudentRows(students);

    // THEN: the caller decides the order (most urgent first), the mapping does not reorder
    expect(rows.map(row => row['student'])).toEqual(['bbbbbbbb', 'aaaaaaaa']);
  });

  it('toStudentRows_noStudents_returnsNoRows', () => {
    // GIVEN / WHEN / THEN
    expect(toStudentRows([])).toEqual([]);
  });
});

describe('riskFilterOptions', () => {
  const panel: Pick<TeacherPanel, 'riskDistribution' | 'students'> = {
    riskDistribution: { RED: 2, GREEN: 5 },
    students: Array.from({ length: 8 }, () => student()),
  };

  it('riskFilterOptions_panel_listsEveryoneFirstThenTheLevelsBySeverity', () => {
    // GIVEN / WHEN
    const options = riskFilterOptions(panel);

    // THEN
    expect(options.map(option => option.value)).toEqual(['ALL', 'RED', 'YELLOW', 'GREEN']);
  });

  it('riskFilterOptions_panel_showsHowManyStudentsEachOptionHolds', () => {
    // GIVEN / WHEN
    const options = riskFilterOptions(panel);

    // THEN: the level nobody is in counts as zero
    expect(options.map(option => option.label)).toEqual([
      'Todos (8)',
      '🔴 Riesgo alto (2)',
      '🟡 Riesgo medio (0)',
      '🟢 Riesgo bajo (5)',
    ]);
  });
});

describe('toRiskFilter', () => {
  it('toRiskFilter_knownLevel_returnsThatLevel', () => {
    // GIVEN / WHEN / THEN
    expect(toRiskFilter('YELLOW')).toBe('YELLOW');
  });

  it('toRiskFilter_all_returnsAll', () => {
    // GIVEN / WHEN / THEN
    expect(toRiskFilter('ALL')).toBe('ALL');
  });

  it('toRiskFilter_undefined_returnsAll', () => {
    // GIVEN / WHEN / THEN
    expect(toRiskFilter(undefined)).toBe('ALL');
  });

  it('toRiskFilter_unknownValue_returnsAll', () => {
    // GIVEN / WHEN / THEN
    expect(toRiskFilter('PURPLE')).toBe('ALL');
  });
});

describe('describePanelFailure', () => {
  const failure = (status: number): unknown => new HttpErrorResponse({ status });

  it('describePanelFailure_forbidden_saysThereIsNoAccessAndDoesNotOfferRetry', () => {
    // GIVEN / WHEN
    const result = describePanelFailure(failure(403));

    // THEN
    expect(result.title).toBe('Sin acceso a este curso');
    expect(result.retryable).toBe(false);
  });

  it('describePanelFailure_notFound_saysTheCourseDoesNotExist', () => {
    // GIVEN / WHEN
    const result = describePanelFailure(failure(404));

    // THEN
    expect(result.title).toBe('Curso no encontrado');
    expect(result.retryable).toBe(false);
  });

  it('describePanelFailure_badRequest_saysTheIdIsInvalid', () => {
    // GIVEN / WHEN
    const result = describePanelFailure(failure(400));

    // THEN
    expect(result.title).toBe('Identificador de curso inválido');
    expect(result.retryable).toBe(false);
  });

  it('describePanelFailure_serverError_offersRetry', () => {
    // GIVEN / WHEN
    const result = describePanelFailure(failure(500));

    // THEN
    expect(result.title).toBe('No se pudo cargar el panel');
    expect(result.retryable).toBe(true);
  });

  it('describePanelFailure_networkFailure_offersRetry', () => {
    // GIVEN: status 0 is a request that never got an answer
    // WHEN
    const result = describePanelFailure(failure(0));

    // THEN
    expect(result.retryable).toBe(true);
  });

  it('describePanelFailure_notAnHttpError_offersRetry', () => {
    // GIVEN / WHEN
    const result = describePanelFailure(new Error('boom'));

    // THEN
    expect(result.retryable).toBe(true);
  });

  it('describePanelFailure_forbiddenWithBackendText_doesNotRepeatIt', () => {
    // GIVEN: the backend text of a 403 can name the rule that denied access
    const error = new HttpErrorResponse({
      status: 403,
      error: { message: 'teacher not assigned' },
    });

    // WHEN
    const result = describePanelFailure(error);

    // THEN
    expect(result.message).not.toContain('teacher not assigned');
  });
});
