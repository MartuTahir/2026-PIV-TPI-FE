import { registerLocaleData } from '@angular/common';
import localeEsAr from '@angular/common/locales/es-AR';

import { DEFAULT_SYSTEM_SETTINGS } from '../../../core/config/system-settings';
import { formatInstant } from '../../../core/format/regional-format';
import type { UserNotification } from './models/notification.model';
import { absoluteTime, dayLabel, groupByDay, relativeTime } from './notification-time';

registerLocaleData(localeEsAr);

const NOW = new Date(2026, 9, 23, 15, 0, 0);

function ago(ms: number): string {
  return new Date(NOW.getTime() - ms).toISOString();
}

function notice(id: string, createdAt: string, isRead = false): UserNotification {
  return { id, userId: 'u', title: id, body: '', isRead, createdAt, targetUrl: null };
}

describe('relativeTime', () => {
  it('says "now" for a notice that just arrived', () => {
    expect(relativeTime(ago(10_000), NOW, 'es')).toBe('Ahora');
  });

  it('counts minutes and hours, capitalized', () => {
    expect(relativeTime(ago(4 * 60_000), NOW, 'es')).toBe('Hace 4 minutos');
    expect(relativeTime(ago(3 * 3_600_000), NOW, 'es')).toBe('Hace 3 horas');
  });

  it('abbreviates the units in the short style', () => {
    expect(relativeTime(ago(4 * 60_000), NOW, 'es', 'short')).toBe('Hace 4 min');
  });

  it('says "yesterday" for the previous calendar day', () => {
    const yesterday = new Date(2026, 9, 22, 20, 0, 0).toISOString();
    expect(relativeTime(yesterday, NOW, 'es')).toBe('Ayer');
  });

  it('shows the date once the notice is a week old', () => {
    const old = new Date(2026, 9, 1, 10, 0, 0).toISOString();
    expect(relativeTime(old, NOW, 'es')).toBe(
      formatInstant(old, 'd MMM y', 'es', DEFAULT_SYSTEM_SETTINGS.timeZone),
    );
  });

  it('returns an unreadable date as it came', () => {
    expect(relativeTime('not a date', NOW, 'es')).toBe('not a date');
    expect(absoluteTime('not a date', 'es')).toBe('not a date');
  });
});

describe('dayLabel', () => {
  it('names today and yesterday', () => {
    expect(dayLabel(new Date(2026, 9, 23, 8), NOW, 'es')).toBe('hoy');
    expect(dayLabel(new Date(2026, 9, 22, 8), NOW, 'es')).toBe('ayer');
  });

  it('adds the year only to dates of another year', () => {
    expect(dayLabel(new Date(2026, 9, 1), NOW, 'es')).not.toContain('2026');
    expect(dayLabel(new Date(2025, 9, 1), NOW, 'es')).toContain('2025');
  });
});

describe('groupByDay', () => {
  it('groups consecutive notices of the same day and counts their unread ones', () => {
    const groups = groupByDay(
      [
        notice('a', new Date(2026, 9, 23, 14).toISOString()),
        notice('b', new Date(2026, 9, 23, 9).toISOString(), true),
        notice('c', new Date(2026, 9, 22, 18).toISOString()),
      ],
      NOW,
      'es',
    );

    expect(
      groups.map(group => [group.label, group.items.map(item => item.id), group.unread]),
    ).toEqual([
      ['hoy', ['a', 'b'], 1],
      ['ayer', ['c'], 1],
    ]);
  });

  it('keeps a notice with an unreadable date in the group before it', () => {
    const groups = groupByDay(
      [notice('a', new Date(2026, 9, 23, 14).toISOString()), notice('b', 'broken')],
      NOW,
      'es',
    );

    expect(groups.length).toBe(1);
    expect(groups[0].items.map(item => item.id)).toEqual(['a', 'b']);
  });

  it('returns no groups for an empty page', () => {
    expect(groupByDay([], NOW, 'es')).toEqual([]);
  });
});
