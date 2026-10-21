import { expect } from 'vitest';

import {
  actorRoleKey,
  auditActionKey,
  auditReason,
  INTERVAL_PRESETS,
  intervalText,
} from './calibration-governance.view';

const KEY = 'admin.calibrationGovernance';

describe('calibration governance view', () => {
  it('names every known action and falls back for a new one', () => {
    expect(auditActionKey('DRAFT_CREATED')).toBe(`${KEY}.audit.actions.DRAFT_CREATED`);
    expect(auditActionKey('golden_set.published')).toBe(`${KEY}.audit.actions.other`);
  });

  it('names the known roles only', () => {
    expect(actorRoleKey('SYSTEM')).toBe(`${KEY}.audit.roles.SYSTEM`);
    expect(actorRoleKey('PROFESSOR')).toBeNull();
    expect(actorRoleKey(null)).toBeNull();
  });

  it('shows typed reasons, names known codes and hides the rest', () => {
    expect(auditReason('  pedido del docente ')).toEqual({ text: 'pedido del docente' });
    expect(auditReason('RUN_QUEUED')).toEqual({ key: `${KEY}.audit.reasons.RUN_QUEUED` });
    expect(auditReason('SOME_CODE')).toBeNull();
    expect(auditReason('   ')).toBeNull();
    expect(auditReason(undefined)).toBeNull();
  });

  it('says an interval in its largest whole unit', () => {
    expect(intervalText(86_400)).toEqual({ key: `${KEY}.policy.every.daysOne`, count: 1 });
    expect(intervalText(604_800)).toEqual({ key: `${KEY}.policy.every.days`, count: 7 });
    expect(intervalText(3_600)).toEqual({ key: `${KEY}.policy.every.hoursOne`, count: 1 });
    expect(intervalText(21_600)).toEqual({ key: `${KEY}.policy.every.hours`, count: 6 });
    expect(intervalText(60)).toEqual({ key: `${KEY}.policy.every.minutesOne`, count: 1 });
    expect(intervalText(90)).toEqual({ key: `${KEY}.policy.every.seconds`, count: 90 });
  });

  it('offers intervals from every hour to every month, in order', () => {
    expect(INTERVAL_PRESETS[0]).toBe(3_600);
    expect(INTERVAL_PRESETS).toEqual([...INTERVAL_PRESETS].sort((a, b) => a - b));
  });
});
