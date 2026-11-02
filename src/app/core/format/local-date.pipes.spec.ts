import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { I18nPort } from '../i18n';
import { FakeI18nPort, provideFakeI18n } from '../i18n/i18n-testing';
import { LocalDateTimePipe, LocalDayPipe } from './local-date.pipes';

function setup(): { day: LocalDayPipe; dateTime: LocalDateTimePipe; i18n: FakeI18nPort } {
  TestBed.configureTestingModule({
    providers: [provideFakeI18n(), LocalDayPipe, LocalDateTimePipe],
  });
  return {
    day: TestBed.inject(LocalDayPipe),
    dateTime: TestBed.inject(LocalDateTimePipe),
    i18n: TestBed.inject(I18nPort) as FakeI18nPort,
  };
}

describe('local date pipes', () => {
  it('writes the day in the order of the active language, and again after a change', async () => {
    const { day, i18n } = setup();
    expect(day.transform('2026-10-24T12:00:00Z', 'UTC')).toBe('24/10/2026');

    await i18n.setLang('en');

    expect(day.transform('2026-10-24T12:00:00Z', 'UTC')).toBe('10/24/2026');
  });

  it('reads a midnight-UTC day in UTC so it does not move west of it', () => {
    const { day } = setup();
    expect(day.transform('2026-10-24T00:00:00Z', 'UTC')).toBe('24/10/2026');
  });

  it('writes day and time on a 24-hour clock in every language, never AM or PM', async () => {
    const { dateTime, i18n } = setup();
    const afternoon = new Date(2026, 9, 24, 15, 45);
    const midnight = new Date(2026, 9, 24, 0, 5);
    expect(dateTime.transform(afternoon)).toBe('24/10/2026, 15:45');
    expect(dateTime.transform(midnight)).toBe('24/10/2026, 00:05');

    await i18n.setLang('en');

    expect(dateTime.transform(afternoon)).toBe('10/24/2026, 15:45');
    expect(dateTime.transform(midnight)).toBe('10/24/2026, 00:05');
  });

  it('returns an empty text for a missing or invalid value', () => {
    const { day, dateTime } = setup();
    expect([day.transform(null), day.transform('nope'), dateTime.transform(undefined)]).toEqual([
      '',
      '',
      '',
    ]);
  });
});
