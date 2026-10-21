import { describe, expect, it } from 'vitest';

import { spanishI18n } from '../../../core/i18n/i18n-testing';
import { GoalStatus } from './course-goals-manage.models';
import { goalActionsFor, goalClosingDate } from './goal-manage-display';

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

  describe('goalClosingDate', () => {
    it('shows the closing date and time in the active locale', () => {
      expect(goalClosingDate(i18n, CLOSES_AT)).toBe(CLOSES_AT_TEXT);
    });

    it('shows an unreadable deadline as the server sent it', () => {
      expect(goalClosingDate(i18n, 'soon')).toBe('soon');
    });
  });
});
