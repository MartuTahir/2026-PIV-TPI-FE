import { SKIP_CASE_CONVERSION } from '../../../../../core/interceptors/case-converter.interceptor';

import { ReportConfig } from '../../../data-access/reports.models';
import {
  DEFAULT_PAGE_SIZE,
  DIMENSION_LABELS,
  MAX_PAGE_SIZE,
  METRIC_LABELS,
  MIN_PAGE_SIZE,
  RISK_LEVEL_LABELS,
  camelCaseBody,
  configRunRequest,
  templateRunRequest,
} from './report-builder.models';

const CONFIG: ReportConfig = {
  courseId: null,
  metrics: ['ACTIVE_STUDENTS'],
  groupBy: ['COURSE'],
  riskLevels: ['RED'],
  from: '2026-09-01',
  to: '2026-09-30',
};

describe('report-builder.models', () => {
  it('configRunRequest_withDefaults_runsTheConfigWithoutTemplate', () => {
    // GIVEN / WHEN
    const request = configRunRequest(CONFIG);

    // THEN: template xor config, first page, default size
    expect(request).toEqual({ templateId: null, config: CONFIG, page: 0, size: DEFAULT_PAGE_SIZE });
  });

  it('templateRunRequest_withPage_runsTheTemplateWithoutConfig', () => {
    // GIVEN / WHEN
    const request = templateRunRequest(7, 3, 20);

    // THEN
    expect(request).toEqual({ templateId: 7, config: null, page: 3, size: 20 });
  });

  it('pageSizeBounds_mirrorTheBackend', () => {
    // GIVEN / WHEN / THEN: ReportRunRequestDto accepts 1 to 100 and defaults to 50
    expect(MIN_PAGE_SIZE).toBe(1);
    expect(MAX_PAGE_SIZE).toBe(100);
    expect(DEFAULT_PAGE_SIZE).toBe(50);
  });

  it('camelCaseBody_called_skipsTheCaseConverter', () => {
    // GIVEN / WHEN
    const context = camelCaseBody();

    // THEN
    expect(context.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('METRIC_LABELS_everyMetric_hasALabel', () => {
    // GIVEN / WHEN
    const labels = Object.values(METRIC_LABELS);

    // THEN: the 15 metrics of the closed catalog
    expect(labels.length).toBe(15);
    for (const label of labels) {
      expect(label.trim().length).toBeGreaterThan(0);
    }
  });

  it('DIMENSION_LABELS_offersNoTeacherDimension', () => {
    // GIVEN / WHEN
    const dimensions = Object.keys(DIMENSION_LABELS);

    // THEN: anti-comparison (HU12 CA4): a report is never grouped by teacher
    expect(dimensions.sort()).toEqual(['CHALLENGE', 'COURSE', 'RISK_LEVEL', 'WEEK']);
    expect(dimensions).not.toContain('TEACHER');
  });

  it('RISK_LEVEL_LABELS_everyLevel_hasALabel', () => {
    // GIVEN / WHEN / THEN
    expect(RISK_LEVEL_LABELS).toEqual({
      GREEN: 'Riesgo bajo',
      YELLOW: 'Riesgo medio',
      RED: 'Riesgo alto',
    });
  });
});
