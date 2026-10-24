import type { UserNotification } from './models/notification.model';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Below this, a notice reads as "now" instead of "0 minutes ago". */
const JUST_NOW = 45_000;
/** From this age on, a notice shows its date instead of "n days ago". */
const DATE_FROM = 7 * DAY;

/** Notices of one calendar day, as the history lists them under a day heading. */
export interface NotificationDayGroup {
  /** Local calendar day, `yyyy-MM-dd`. */
  readonly key: string;
  /** Day heading in the active language: "hoy", "ayer" or the date. */
  readonly label: string;
  /** Unread notices of the group. */
  readonly unread: number;
  readonly items: readonly UserNotification[];
}

function capitalize(text: string): string {
  return text.length === 0 ? text : text[0].toLocaleUpperCase() + text.slice(1);
}

function parse(value: string): Date | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Local calendar day of a date, `yyyy-MM-dd`. */
export function localDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Whole calendar days between two dates, counted in local time. */
function calendarDaysBetween(earlier: Date, later: Date): number {
  const start = new Date(earlier.getFullYear(), earlier.getMonth(), earlier.getDate());
  const end = new Date(later.getFullYear(), later.getMonth(), later.getDate());
  return Math.round((end.getTime() - start.getTime()) / DAY);
}

/**
 * How long ago a notice arrived, as people say it: "Ahora", "Hace 4 min", "Ayer", and the
 * date once it is a week old. `short` abbreviates the units, for the bell panel.
 * An unreadable date is returned as it came.
 */
export function relativeTime(
  value: string,
  now: Date,
  locale: string,
  style: 'long' | 'short' = 'long',
): string {
  const date = parse(value);
  if (!date) {
    return value;
  }
  const elapsed = Math.max(0, now.getTime() - date.getTime());
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style });
  if (elapsed < JUST_NOW) {
    return capitalize(format.format(0, 'second'));
  }
  if (elapsed < HOUR) {
    return capitalize(format.format(-Math.max(1, Math.floor(elapsed / MINUTE)), 'minute'));
  }
  if (elapsed < DAY && calendarDaysBetween(date, now) === 0) {
    return capitalize(format.format(-Math.floor(elapsed / HOUR), 'hour'));
  }
  if (elapsed < DATE_FROM) {
    return capitalize(format.format(-Math.max(1, calendarDaysBetween(date, now)), 'day'));
  }
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date);
}

/** Full date and time of a notice, for the tooltip of its relative time. */
export function absoluteTime(value: string, locale: string): string {
  const date = parse(value);
  if (!date) {
    return value;
  }
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

/** Heading of a calendar day: "hoy", "ayer", or the date (with the year when it is not this one). */
export function dayLabel(date: Date, now: Date, locale: string): string {
  const days = calendarDaysBetween(date, now);
  if (days === 0 || days === 1) {
    return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-days, 'day');
  }
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  }).format(date);
}

/**
 * Splits a page of notices into calendar days, keeping the order the backend sent them in
 * (newest first). A notice with an unreadable date joins the group before it.
 */
export function groupByDay(
  items: readonly UserNotification[],
  now: Date,
  locale: string,
): NotificationDayGroup[] {
  const groups: { key: string; label: string; items: UserNotification[] }[] = [];
  for (const item of items) {
    const date = parse(item.createdAt);
    const key = date ? localDayKey(date) : (groups.at(-1)?.key ?? 'unknown');
    let group = groups.at(-1);
    if (group?.key !== key) {
      group = { key, label: date ? dayLabel(date, now, locale) : '', items: [] };
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups.map(group => ({
    ...group,
    unread: group.items.filter(item => !item.isRead).length,
  }));
}
