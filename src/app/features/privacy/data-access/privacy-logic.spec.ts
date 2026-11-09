import { describe, expect, it } from 'vitest';

import { deadlineState, elevationMinutesLeft } from './deadline';
import type { Floor, Term } from './privacy.models';
import {
  EMPTY_DRAFT,
  draftProblems,
  needsReason,
  needsValue,
  requesterAllowed,
  toCreateBody,
  usesScope,
} from './request-form.model';
import { validateTerms } from './retention-floors';
import { statusTone } from './status-tone';

const NOW = new Date('2026-11-10T12:00:00Z');
const day = (offset: number): string => new Date(NOW.getTime() + offset * 86_400_000).toISOString();

describe('deadlineState', () => {
  it('is ok while there is time and no warning yet', () => {
    expect(deadlineState({ status: 'RECEIVED', dueAt: day(5), warningAt: day(3) }, NOW)).toEqual({
      level: 'ok',
      daysLeft: 5,
    });
  });

  it('warns once the warning date passed', () => {
    expect(
      deadlineState({ status: 'IN_REVIEW', dueAt: day(2), warningAt: day(-1) }, NOW).level,
    ).toBe('warning');
  });

  it('marks overdue by the date or by the flag, and keeps it open', () => {
    expect(deadlineState({ status: 'RECEIVED', dueAt: day(-2) }, NOW)).toEqual({
      level: 'overdue',
      daysLeft: -2,
    });
    expect(deadlineState({ status: 'IN_REVIEW', dueAt: day(1), overdue: true }, NOW).level).toBe(
      'overdue',
    );
  });

  it('stops the clock only when the request is closed', () => {
    for (const status of ['INFORMED', 'REJECTED', 'FAILED', 'CANCELLED'] as const) {
      expect(deadlineState({ status, dueAt: day(-9), overdue: true }, NOW).level).toBe('closed');
    }
    expect(
      deadlineState({ status: 'IN_EXECUTION', dueAt: day(-9), overdue: true }, NOW).level,
    ).toBe('overdue');
  });

  it('computes the minutes left of an elevation and never goes below zero', () => {
    expect(elevationMinutesLeft(new Date(NOW.getTime() + 9.5 * 60_000).toISOString(), NOW)).toBe(
      10,
    );
    expect(elevationMinutesLeft(new Date(NOW.getTime() - 60_000).toISOString(), NOW)).toBe(0);
    expect(elevationMinutesLeft(null, NOW)).toBe(0);
  });
});

describe('validateTerms', () => {
  const floors: Floor[] = [
    { category: 'B', minDays: 30, recommendedDays: 180 },
    { category: 'C', minDays: 730, recommendedDays: 1825 },
    { category: 'D', minDays: 1, recommendedDays: null },
  ];
  const term = (dataKey: string, category: string, termDays: number | null): Term => ({
    dataKey,
    category,
    termDays,
  });

  it('blocks a zero term for B and D, and anything below the floor', () => {
    const issues = validateTerms(
      [term('b0', 'B', 0), term('d0', 'D', 0), term('c1', 'C', 365), term('b10', 'B', 10)],
      floors,
    );
    expect(issues).toEqual([
      { dataKey: 'b0', issue: 'ZERO_NOT_ALLOWED', blocking: true },
      { dataKey: 'd0', issue: 'ZERO_NOT_ALLOWED', blocking: true },
      { dataKey: 'c1', issue: 'BELOW_FLOOR', blocking: true },
      { dataKey: 'b10', issue: 'BELOW_FLOOR', blocking: true },
    ]);
  });

  it('only warns between the floor and the recommended value', () => {
    expect(validateTerms([term('c', 'C', 1000)], floors)).toEqual([
      { dataKey: 'c', issue: 'BELOW_RECOMMENDED', blocking: false },
    ]);
  });

  it('never reports category A (immediate deletion) nor open-ended D', () => {
    expect(validateTerms([term('a', 'A', 0), term('d', 'D', null)], floors)).toEqual([]);
  });
});

describe('request form model', () => {
  it('knows which fields each type uses', () => {
    expect(usesScope('ACCESS')).toBe(false);
    expect(usesScope('ERASURE')).toBe(true);
    expect(needsReason('ERASURE')).toBe(true);
    expect(needsReason('OBJECTION')).toBe(true);
    expect(needsReason('RESTRICTION')).toBe(false);
    expect(needsValue('RECTIFICATION')).toBe(true);
    expect(needsValue('ERASURE')).toBe(false);
  });

  it('lets heirs ask only for access', () => {
    expect(requesterAllowed('ACCESS', 'HEIR')).toBe(true);
    expect(requesterAllowed('ERASURE', 'HEIR')).toBe(false);
    expect(requesterAllowed('ERASURE', 'SELF')).toBe(true);
  });

  it('lists what blocks sending, in the order of the form', () => {
    expect(draftProblems(EMPTY_DRAFT)).toEqual(['type', 'acknowledged']);
    expect(draftProblems({ ...EMPTY_DRAFT, type: 'ERASURE', acknowledged: true })).toEqual([
      'reason',
    ]);
    expect(draftProblems({ ...EMPTY_DRAFT, type: 'RECTIFICATION', acknowledged: true })).toEqual([
      'field',
      'newValue',
      'evidence',
    ]);
    expect(
      draftProblems({
        ...EMPTY_DRAFT,
        type: 'ERASURE',
        reason: 'Me voy de la facultad',
        acknowledged: true,
      }),
    ).toEqual([]);
  });

  it('sends no scope for access and no value outside a rectification', () => {
    const confirmation = { password: 'x', twoFactorCode: '123456' };
    const access = toCreateBody(
      { ...EMPTY_DRAFT, type: 'ACCESS', scopeDataKeys: ['users.profile'], acknowledged: true },
      confirmation,
    );
    expect(access.scopeDataKeys).toBeUndefined();
    expect(access.items).toBeUndefined();
    const erasure = toCreateBody(
      {
        ...EMPTY_DRAFT,
        type: 'ERASURE',
        scopeDataKeys: ['users.profile'],
        reason: ' motivo ',
        acknowledged: true,
      },
      confirmation,
    );
    expect(erasure.scopeDataKeys).toEqual(['users.profile']);
    expect(erasure.reason).toBe('motivo');
  });

  it('sends a rectification as one item with the field, the value and the proof', () => {
    const body = toCreateBody(
      {
        ...EMPTY_DRAFT,
        type: 'RECTIFICATION',
        field: 'users.identity:first_names',
        newValue: ' Ana ',
        evidenceRef: ' DNI ',
        acknowledged: true,
      },
      { password: 'x', twoFactorCode: '123456' },
    );
    expect(body.items).toEqual([
      { dataKey: 'users.identity', fieldName: 'first_names', newValue: 'Ana', evidenceRef: 'DNI' },
    ]);
  });

  it('refuses to build a body without a type', () => {
    expect(() => toCreateBody(EMPTY_DRAFT, { password: 'x', twoFactorCode: '1' })).toThrow();
  });
});

describe('statusTone', () => {
  it('marks refusals as danger, the answer as success and the rest as in progress', () => {
    expect(statusTone('REJECTED')).toBe('danger');
    expect(statusTone('FAILED')).toBe('danger');
    expect(statusTone('INFORMED')).toBe('success');
    expect(statusTone('IN_REVIEW')).toBe('primary');
  });
});
