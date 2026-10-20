import { describe, expect, it } from 'vitest';

import { I18nPort } from '../../../core/i18n';
import { englishI18n, spanishI18n } from '../../../core/i18n/i18n-testing';
import { GoalStatus } from './course-goals-manage.models';
import { formatGoalAmount, goalActionsFor, goalDeadlineText } from './goal-manage-display';

const i18n = spanishI18n();
/** Read as UTC, like every tpi-market date. */
const CLOSES_AT = '2026-12-01T23:59:59';
const CLOSES_AT_TEXT = new Date(Date.UTC(2026, 11, 1, 23, 59, 59)).toLocaleDateString('es-AR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

describe('goal manage display', () => {
  describe('goalActionsFor', () => {
    it.each<[GoalStatus, string[]]>([
      ['DRAFT', ['viewDetail', 'publish', 'edit', 'discardDraft']],
      ['OPEN', ['viewDetail', 'edit', 'cancel']],
      ['SETTLING', ['viewDetail']],
      ['FUNDED', ['viewDetail']],
      ['FORFEITING', ['viewDetail']],
      ['FAILED', ['viewDetail']],
      ['CANCELLED', ['viewDetail']],
    ])('offers a %s goal %j', (status, actions) => {
      expect(goalActionsFor(status, false)).toEqual(actions);
    });

    it.each<GoalStatus>(['DRAFT', 'OPEN', 'FUNDED'])(
      'only lets a read-only professor view a %s goal',
      status => {
        expect(goalActionsFor(status, true)).toEqual(['viewDetail']);
      },
    );
  });

  describe('goalDeadlineText', () => {
    const open = { status: 'OPEN' as const, closesAt: CLOSES_AT };

    it.each([
      ['days while more than one is left', Date.UTC(2026, 10, 1, 12), '30 días restantes'],
      ['hours inside the last day', Date.UTC(2026, 11, 1, 18), '5 horas restantes'],
      ['minutes in the last two hours', Date.UTC(2026, 11, 1, 22, 44, 59), '75 minutos restantes'],
    ])('keeps the date apart from the time left, in %s', (_, now, remaining) => {
      expect(goalDeadlineText(i18n, open, new Date(now))).toEqual({
        date: CLOSES_AT_TEXT,
        remaining,
      });
    });

    it.each([
      ['an OPEN goal past its deadline', open],
      ['a goal that no longer runs', { status: 'FUNDED' as const, closesAt: CLOSES_AT }],
    ])('shows no time left on %s', (_, goal) => {
      const now = new Date(Date.UTC(2026, 11, 2));

      expect(goalDeadlineText(i18n, goal, now)).toEqual({ date: CLOSES_AT_TEXT, remaining: null });
    });

    it('shows an unreadable deadline as the server sent it', () => {
      expect(goalDeadlineText(i18n, { status: 'DRAFT', closesAt: 'soon' }, new Date())).toEqual({
        date: 'soon',
        remaining: null,
      });
    });
  });

  describe('formatGoalAmount', () => {
    it.each<[I18nPort, string]>([
      [spanishI18n(), '12.500'],
      [englishI18n(), '12,500'],
    ])('groups thousands in the active language', (port, expected) => {
      expect(formatGoalAmount(port, 12500)).toBe(expected);
    });
  });
});
