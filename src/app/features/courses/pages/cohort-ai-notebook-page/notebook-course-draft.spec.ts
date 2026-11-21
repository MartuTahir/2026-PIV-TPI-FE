import { expect } from 'vitest';

import {
  ceilingOf,
  changeOf,
  draftOf,
  firstDayOf,
  invalidFields,
  wholeNumber,
} from './notebook-course-draft';
import { ownKeyFixture, settingsFixture } from './notebook-course-settings.testing';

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
    const settings = ownKeyFixture();
    expect(changeOf(settings, draftOf(settings))).toEqual({
      interactionPeriod: null,
      resetDay: null,
      resetHour: null,
      resetMinute: null,
      interactionLimit: null,
      maxFiles: null,
      maxFileMb: null,
      notebookEnabled: null,
      studentKeyEnabled: null,
      priceCredits: null,
    });
  });

  it('sends the period with its day and the hour and minutes apart', () => {
    const settings = ownKeyFixture();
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
      resetHour: 8,
      resetMinute: 5,
      interactionLimit: null,
    });
    expect(changeOf(settings, { ...draft, period: 'DAILY', day: '', limit: '30' })).toMatchObject({
      interactionPeriod: 'DAILY',
      resetDay: null,
      interactionLimit: 30,
    });
  });

  it('turns the switches off only as false and sends a price of its own', () => {
    const settings = ownKeyFixture();
    const draft = {
      ...draftOf(settings),
      notebookEnabled: false,
      studentKeyEnabled: false,
      price: '0',
    };
    expect(changeOf(settings, draft)).toMatchObject({
      notebookEnabled: false,
      studentKeyEnabled: false,
      priceCredits: 0,
    });
  });

  it('has no cap but the upload limit, since the teacher only edits with their own key', () => {
    const settings = ownKeyFixture();
    const high = { ...draftOf(settings), limit: '5000', files: '500', mb: '25' };
    expect(invalidFields(settings, high)).toEqual([]);
    expect(invalidFields(settings, { ...high, mb: '26' })).toEqual(['mb']);
    expect(ceilingOf(settings, 'limit')).toBeNull();
    expect(ceilingOf(settings, 'files')).toBeNull();
    expect(ceilingOf(settings, 'mb')).toBe(25);
  });

  it('refuses a bad time, a missing day, a zero and a bad price', () => {
    const settings = ownKeyFixture();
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
