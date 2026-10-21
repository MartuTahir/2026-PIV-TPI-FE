import { describe, expect, it } from 'vitest';

import { BugFixBaseline, BugFixBaselineStatus } from './challenge-authoring.models';
import { bugFixBaselineNotice } from './bug-fix-baseline-notice';

const run = (
  status: BugFixBaselineStatus,
  overrides: Partial<BugFixBaseline> = {},
): BugFixBaseline => ({
  baselineId: 'run-1',
  status,
  templateCommitSha: 'a'.repeat(40),
  testsCommitSha: 'b'.repeat(40),
  failingTests: ['T#divides', 'T#averages'],
  passingTests: ['T#adds'],
  reason: null,
  requestedAt: '2026-10-21T12:00:00Z',
  completedAt: null,
  ...overrides,
});

describe('bugFixBaselineNotice', () => {
  it('tells in green how many tests pass and how many the student must fix', () => {
    expect(bugFixBaselineNotice(run('READY'), false)).toEqual({
      key: 'run-1:READY',
      kind: 'success',
      titleKey: 'practicalAuthoringV2.bugFixBaseline.title.READY',
      detailKey: 'practicalAuthoringV2.bugFixBaseline.body.READY',
      params: { passing: 1, failing: 2 },
    });
  });

  it('warns when no test detects the bug', () => {
    expect(bugFixBaselineNotice(run('INVALID'), false)).toMatchObject({
      key: 'run-1:INVALID',
      kind: 'warning',
    });
  });

  it('reports a failed run with its detail and a failed read', () => {
    expect(
      bugFixBaselineNotice(run('FAILED', { reason: 'does not compile' }), false),
    ).toMatchObject({
      kind: 'error',
      params: { reason: 'does not compile' },
    });
    expect(bugFixBaselineNotice(run('FAILED'), false)?.params).toEqual({ reason: '' });
    expect(bugFixBaselineNotice(null, true)).toMatchObject({ key: 'LOAD_FAILED', kind: 'error' });
  });

  it('tells nothing while the run is pending or when there is none', () => {
    expect(bugFixBaselineNotice(run('PENDING'), false)).toBeNull();
    expect(bugFixBaselineNotice(null, false)).toBeNull();
  });
});
