import { Pipe, PipeTransform, inject } from '@angular/core';

import { I18nPort } from '../i18n';
import { DateInput } from './regional-format';

function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/*
 * Impure on purpose, like `TPipe`: the text depends on the active language, which is read from a
 * signal, so OnPush/zoneless views refresh when the language changes.
 *
 * These follow the language, not the system settings (`appDate`, `appDateTime` follow SYS-03).
 */

/** Day in the order of the language: `{{ at | localDay }}` is `24/10/2026` or `10/24/2026`. */
@Pipe({ name: 'localDay', standalone: true, pure: false })
export class LocalDayPipe implements PipeTransform {
  private readonly i18n = inject(I18nPort);

  /** @param timeZone IANA zone to read the day in (`'UTC'` for a date stored as midnight UTC). */
  transform(value: DateInput, timeZone?: string): string {
    const date = toDate(value);
    if (!date) return '';
    return new Intl.DateTimeFormat(this.i18n.locale(), {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone,
    }).format(date);
  }
}

/**
 * Day and time on a 24-hour clock in every language, shared by the pipe and the screens that
 * format a date by hand. h23 and not hour12:false: some locales print midnight as 24:00 with the latter.
 */
export const LOCAL_DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
};

/** Day and time of the language on a 24-hour clock, never AM/PM: `{{ at | localDateTime }}` is `24/10/2026, 15:45` or `10/24/2026, 15:45`. */
@Pipe({ name: 'localDateTime', standalone: true, pure: false })
export class LocalDateTimePipe implements PipeTransform {
  private readonly i18n = inject(I18nPort);

  transform(value: DateInput): string {
    const date = toDate(value);
    if (!date) return '';
    return new Intl.DateTimeFormat(this.i18n.locale(), LOCAL_DATE_TIME_OPTIONS).format(date);
  }
}
