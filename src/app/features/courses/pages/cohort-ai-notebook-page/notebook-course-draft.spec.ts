import { expect } from 'vitest';

import {
  ceilingOf,
  changeOf,
  draftOf,
  firstDayOf,
  invalidFields,
  wholeNumber,
} from './notebook-course-draft';
import { settingsFixture } from './notebook-course-settings.testing';

describe('notebook course draft', () => {
  it('reads what rules in the course', () => {
    expect(draftOf(settingsFixture())).toEqual({
      period: 'WEEKLY',
      day: '1',
      hour: '0',
      minute: '00',
      limit: '200',
      files: '10',
      mb: '20',
      price: '50',
      notebookEnabled: true,
      studentKeyEnabled: true,
    });
  });

  it('sends null for what equals the institution, so it keeps following it', () => {
    const settings = settingsFixture();
    expect(changeOf(settings, draftOf(settings))).toEqual({
      interactionPeriod: null,
      resetDay: null,
      resetTime: null,
      interactionLimit: null,
      maxFiles: null,
      maxFileMb: null,
      notebookEnabled: null,
      studentKeyEnabled: null,
    });
  });

  it('sends the period with its day and the time as HH:mm', () => {
    const settings = settingsFixture();
    const draft = {
      ...draftOf(settings),
      period: 'MONTHLY' as const,
      day: '0',
      hour: '8',
      minute: '5',
    };
    expect(changeOf(settings, { ...draft, limit: '800' })).toMatchObject({
      interactionPeriod: 'MONTHLY',
      resetDay: 0,
      resetTime: '08:05',
      interactionLimit: null,
    });
    expect(changeOf(settings, { ...draft, period: 'DAILY', day: '', limit: '30' })).toMatchObject({
      interactionPeriod: 'DAILY',
      resetDay: null,
      interactionLimit: 30,
    });
  });

  it('turns the switches off only as false', () => {
    const settings = settingsFixture();
    const draft = { ...draftOf(settings), notebookEnabled: false, studentKeyEnabled: false };
    expect(changeOf(settings, draft)).toMatchObject({
      notebookEnabled: false,
      studentKeyEnabled: false,
    });
  });

  it('sends the price only with the teacher key', () => {
    const own = settingsFixture({ answersWith: 'TEACHER', ceilingsApply: false });
    expect(changeOf(own, { ...draftOf(own), price: '0' })).toMatchObject({
      questionPriceCredits: 0,
    });
    expect(changeOf(settingsFixture(), draftOf(settingsFixture()))).not.toHaveProperty(
      'questionPriceCredits',
    );
  });

  it('checks the ceilings only with the institution key', () => {
    const settings = settingsFixture();
    const high = { ...draftOf(settings), limit: '1001', files: '51', mb: '25' };
    expect(invalidFields(settings, high)).toEqual(['limit', 'files', 'mb']);
    const own = settingsFixture({ answersWith: 'TEACHER', ceilingsApply: false });
    expect(invalidFields(own, high)).toEqual([]);
    expect(invalidFields(own, { ...high, mb: '26' })).toEqual(['mb']);
    expect(ceilingOf(own, 'limit', 'DAILY')).toBeNull();
    expect(ceilingOf(settings, 'limit', 'DAILY')).toBe(200);
  });

  it('refuses a bad time, a missing day, a zero and a bad price', () => {
    const settings = settingsFixture({ answersWith: 'TEACHER', ceilingsApply: false });
    const draft = draftOf(settings);
    expect(
      invalidFields(settings, {
        ...draft,
        hour: '24',
        minute: '60',
        day: '',
        limit: '0',
        price: 'x',
      }),
    ).toEqual(['hour', 'minute', 'day', 'limit', 'price']);
  });

  it('reads whole numbers and the first day of each period', () => {
    expect(wholeNumber(' 12 ')).toBe(12);
    expect(wholeNumber('1.5')).toBeNull();
    expect(wholeNumber('-1')).toBeNull();
    expect(firstDayOf('DAILY')).toBe('');
    expect(firstDayOf('MONTHLY')).toBe('1');
  });
});
