import { describe, expect, it } from 'vitest';

import { I18nPort } from '../../../../../core/i18n';

import { ReportMetric } from '../../../data-access/reports.models';
import {
  SURVEY_GROUP_BY,
  SURVEY_METRICS,
  buildSurveyNotice,
  hasSurveyMetric,
} from './survey-metrics';

/** Echoes the key, so a test reads which sentence the notice picked. */
const i18n = { t: (key: string) => key } as unknown as I18nPort;

const KEY = 'admin.reportBuilder.results.survey';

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

  it('buildSurveyNotice_withoutSurveyMetric_isNull', () => {
    // GIVEN / WHEN
    const notice = buildSurveyNotice(['APPROVAL_RATE'], [], i18n);

    // THEN
    expect(notice).toBeNull();
  });

  it('buildSurveyNotice_groupedByCourse_explainsTheEmptyCellsAndThePeriod', () => {
    // GIVEN / WHEN
    const notice = buildSurveyNotice(['CSAT_SATISFIED_PCT'], ['COURSE'], i18n);

    // THEN
    expect(notice).toEqual({
      title: `${KEY}.title`,
      paragraphs: [`${KEY}.visibility`, `${KEY}.period`],
    });
  });

  it('buildSurveyNotice_ungrouped_alsoWarnsThatTheTotalAddsOnlyVisibleCourses', () => {
    // GIVEN / WHEN
    const notice = buildSurveyNotice(['SURVEY_RESPONSES', 'APPROVAL_RATE'], [], i18n);

    // THEN
    expect(notice?.paragraphs).toEqual([`${KEY}.visibility`, `${KEY}.period`, `${KEY}.total`]);
  });
});
