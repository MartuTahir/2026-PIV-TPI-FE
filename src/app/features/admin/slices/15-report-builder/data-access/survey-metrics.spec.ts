import { describe, expect, it } from 'vitest';

import { ReportMetric } from '../../../data-access/reports.models';
import { SURVEY_GROUP_BY, SURVEY_METRICS, hasSurveyMetric } from './survey-metrics';

describe('survey metrics', () => {
  it('SURVEY_METRICS_everySurveyMetric_isListed', () => {
    // GIVEN / WHEN / THEN: the four metrics the backend computes from the closed survey
    expect([...SURVEY_METRICS]).toEqual([
      'CSAT_SATISFIED_PCT',
      'CSAT_DETRACTOR_PCT',
      'SURVEY_RESPONSES',
      'SURVEY_ABSTENTIONS',
    ]);
    expect(SURVEY_GROUP_BY).toBe('COURSE');
  });

  it('hasSurveyMetric_eachSurveyMetric_isDetectedAmongOthers', () => {
    for (const metric of SURVEY_METRICS) {
      // GIVEN / WHEN
      const found = hasSurveyMetric(['APPROVAL_RATE', metric]);

      // THEN
      expect(found).toBe(true);
    }
  });

  it('hasSurveyMetric_activityMetricsOrNone_isFalse', () => {
    // GIVEN
    const activity: ReportMetric[] = ['APPROVAL_RATE', 'RISK_DISTRIBUTION', 'AI_TUTOR_USAGE'];

    // WHEN / THEN
    expect(hasSurveyMetric(activity)).toBe(false);
    expect(hasSurveyMetric([])).toBe(false);
  });
});
