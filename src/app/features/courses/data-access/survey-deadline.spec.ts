import {
  SURVEY_GRACE_DAYS,
  firstOverdueSurvey,
  isSurveyOverdue,
  surveyDaysLeft,
  surveyReminderKey,
} from './survey-deadline';

const ARCHIVED = '2026-11-10T12:00:00Z';
const at = (iso: string): Date => new Date(iso);

describe('survey deadline', () => {
  it('gives five days of grace', () => {
    expect(SURVEY_GRACE_DAYS).toBe(5);
  });

  it('counts the days left, a started day as one', () => {
    expect(surveyDaysLeft(ARCHIVED, at('2026-11-10T12:00:00Z'))).toBe(5);
    expect(surveyDaysLeft(ARCHIVED, at('2026-11-10T18:00:00Z'))).toBe(5);
    expect(surveyDaysLeft(ARCHIVED, at('2026-11-12T12:00:00Z'))).toBe(3);
    expect(surveyDaysLeft(ARCHIVED, at('2026-11-14T13:00:00Z'))).toBe(1);
  });

  it('is over exactly when the fifth day is complete', () => {
    expect(surveyDaysLeft(ARCHIVED, at('2026-11-15T11:59:59Z'))).toBe(1);
    expect(surveyDaysLeft(ARCHIVED, at('2026-11-15T12:00:00Z'))).toBe(0);
    expect(surveyDaysLeft(ARCHIVED, at('2026-12-31T00:00:00Z'))).toBe(0);
  });

  it('does not report more than the grace period when the clock is behind', () => {
    // A device clock before the archive reads as the full period, not as a negative count.
    expect(surveyDaysLeft(ARCHIVED, at('2026-11-01T00:00:00Z'))).toBe(5);
  });

  it('cannot measure without a valid archive date', () => {
    expect(surveyDaysLeft(undefined, new Date())).toBeNull();
    expect(surveyDaysLeft('', new Date())).toBeNull();
    expect(surveyDaysLeft('not a date', new Date())).toBeNull();
  });

  it('never blocks a survey whose date is unknown', () => {
    expect(isSurveyOverdue({ archivedAt: 'not a date' }, new Date())).toBe(false);
  });

  it('knows whether a survey is overdue', () => {
    expect(isSurveyOverdue({ archivedAt: ARCHIVED }, at('2026-11-12T12:00:00Z'))).toBe(false);
    expect(isSurveyOverdue({ archivedAt: ARCHIVED }, at('2026-11-16T12:00:00Z'))).toBe(true);
  });

  it('finds the first overdue survey among the pending ones', () => {
    const recent = { id: 'recent', archivedAt: '2026-11-14T12:00:00Z' };
    const old = { id: 'old', archivedAt: '2026-11-01T12:00:00Z' };

    expect(firstOverdueSurvey([recent, old], at('2026-11-15T12:00:00Z'))?.id).toBe('old');
    expect(firstOverdueSurvey([recent], at('2026-11-15T12:00:00Z'))).toBeUndefined();
    expect(firstOverdueSurvey(undefined, new Date())).toBeUndefined();
  });

  it('picks the wording of the reminder from the days left', () => {
    expect(surveyReminderKey(5)).toBe('surveys.banner.descriptionSoon');
    expect(surveyReminderKey(2)).toBe('surveys.banner.descriptionSoon');
    expect(surveyReminderKey(1)).toBe('surveys.banner.descriptionSoonOne');
    expect(surveyReminderKey(0)).toBe('surveys.banner.description');
    expect(surveyReminderKey(null)).toBe('surveys.banner.description');
  });
});
