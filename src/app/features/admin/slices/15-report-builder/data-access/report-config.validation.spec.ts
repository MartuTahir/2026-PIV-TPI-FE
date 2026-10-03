import { ReportConfig } from '../../../data-access/reports.models';
import { REPORT_CONFIG_ERROR_MESSAGES, validateReportConfig } from './report-config.validation';

const validConfig = (overrides: Partial<ReportConfig> = {}): ReportConfig => ({
  courseId: 'CURS-2W2',
  metrics: ['APPROVAL_RATE'],
  groupBy: [],
  riskLevels: [],
  from: '2026-09-01',
  to: '2026-09-30',
  ...overrides,
});

describe('validateReportConfig', () => {
  it('validateReportConfig_validConfig_returnsNoErrors', () => {
    // GIVEN / WHEN
    const errors = validateReportConfig(validConfig());

    // THEN
    expect(errors).toEqual([]);
  });

  it('validateReportConfig_withoutMetrics_returnsNoMetrics', () => {
    // GIVEN / WHEN
    const errors = validateReportConfig(validConfig({ metrics: [] }));

    // THEN
    expect(errors).toEqual(['NO_METRICS']);
  });

  it('validateReportConfig_withoutStart_returnsPeriodMissing', () => {
    // GIVEN / WHEN
    const errors = validateReportConfig(validConfig({ from: '' }));

    // THEN
    expect(errors).toEqual(['PERIOD_MISSING']);
  });

  it('validateReportConfig_withoutEnd_returnsPeriodMissing', () => {
    // GIVEN / WHEN
    const errors = validateReportConfig(validConfig({ to: '' }));

    // THEN
    expect(errors).toEqual(['PERIOD_MISSING']);
  });

  it('validateReportConfig_endBeforeStart_returnsPeriodReversed', () => {
    // GIVEN / WHEN
    const errors = validateReportConfig(validConfig({ from: '2026-09-30', to: '2026-09-29' }));

    // THEN
    expect(errors).toEqual(['PERIOD_REVERSED']);
  });

  it('validateReportConfig_singleDayPeriod_isValid', () => {
    // GIVEN: start and end on the same day is the shortest valid period
    // WHEN
    const errors = validateReportConfig(validConfig({ from: '2026-09-30', to: '2026-09-30' }));

    // THEN
    expect(errors).toEqual([]);
  });

  it('validateReportConfig_endInTheNextMonth_isValid', () => {
    // GIVEN: a day-of-month lower than the start's must not be read as "before"
    // WHEN
    const errors = validateReportConfig(validConfig({ from: '2026-09-30', to: '2026-10-01' }));

    // THEN
    expect(errors).toEqual([]);
  });

  it('validateReportConfig_severalProblems_returnsEveryError', () => {
    // GIVEN / WHEN
    const errors = validateReportConfig(validConfig({ metrics: [], from: '' }));

    // THEN
    expect(errors).toEqual(['NO_METRICS', 'PERIOD_MISSING']);
  });

  it('REPORT_CONFIG_ERROR_MESSAGES_everyError_hasAMessage', () => {
    // GIVEN / WHEN
    const messages = Object.values(REPORT_CONFIG_ERROR_MESSAGES);

    // THEN
    expect(messages.length).toBe(3);
    for (const message of messages) {
      expect(message.trim().length).toBeGreaterThan(0);
    }
  });
});
