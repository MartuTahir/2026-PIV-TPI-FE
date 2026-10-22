import { describe, expect, it } from 'vitest';

import { BugFixBaseline, BugFixBaselineStatus, BugFixPreview } from './challenge-authoring.models';
import {
  bugFixBaselineNotice,
  bugFixPreviewNotice,
  bugFixRunStatus,
} from './bug-fix-baseline-notice';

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
      detailKey: 'practicalAuthoringV2.bugFixBaseline.body.FAILED',
      params: {},
    });
    expect(bugFixBaselineNotice(null, true)).toMatchObject({ key: 'LOAD_FAILED', kind: 'error' });
  });

  it('tells nothing while the run is pending or when there is none', () => {
    expect(bugFixBaselineNotice(run('PENDING'), false)).toBeNull();
    expect(bugFixBaselineNotice(null, false)).toBeNull();
  });
});

describe('bugFixPreviewNotice', () => {
  const preview = (
    status: BugFixPreview['status'],
    reason: string | null = null,
  ): BugFixPreview => ({
    previewId: 'preview-1',
    status,
    failingTests: ['T#fails'],
    passingTests: ['T#passes'],
    reason,
    requestedAt: '2026-10-21T12:00:00Z',
    completedAt: null,
  });

  it('uses localized invalid-baseline copy instead of backend reason text', () => {
    expect(
      bugFixPreviewNotice(preview('INVALID', 'Every test passes with the original code')),
    ).toMatchObject({
      kind: 'warning',
      titleKey: 'practicalAuthoringV2.bugFixBaseline.title.INVALID',
      detailKey: 'practicalAuthoringV2.bugFixBaseline.body.INVALID',
      params: {},
    });
  });

  it('uses localized generic copy for execution failures', () => {
    expect(bugFixPreviewNotice(preview('FAILED', 'Compilation failed'))).toMatchObject({
      kind: 'error',
      detailKey: 'practicalAuthoringV2.bugFixBaseline.previewFailed',
      params: {},
    });
  });
});

describe('bugFixRunStatus', () => {
  const preview = (status: BugFixBaselineStatus, requestedAt: string): BugFixPreview => ({
    previewId: 'preview-1',
    status,
    failingTests: [],
    passingTests: [],
    reason: null,
    requestedAt,
    completedAt: null,
  });

  it('maps backend statuses to localized labels and kit tones', () => {
    expect(bugFixRunStatus(run('READY'), null, false, false)).toMatchObject({
      labelKey: 'practicalAuthoringV2.bugFixBaseline.status.READY',
      tone: 'success',
    });
    expect(bugFixRunStatus(run('INVALID'), null, false, false)).toMatchObject({
      labelKey: 'practicalAuthoringV2.bugFixBaseline.status.INVALID',
      tone: 'gold',
    });
    expect(bugFixRunStatus(run('FAILED'), null, false, false)).toMatchObject({
      labelKey: 'practicalAuthoringV2.bugFixBaseline.status.FAILED',
      tone: 'danger',
    });
  });

  it('uses the most recently requested preview or baseline', () => {
    expect(
      bugFixRunStatus(run('READY'), preview('PENDING', '2026-10-21T12:01:00Z'), false, false),
    ).toMatchObject({
      labelKey: 'practicalAuthoringV2.bugFixBaseline.status.PENDING',
      tone: 'primary',
    });
    expect(
      bugFixRunStatus(run('PENDING'), preview('INVALID', '2026-10-21T11:59:00Z'), false, false),
    ).toMatchObject({ labelKey: 'practicalAuthoringV2.bugFixBaseline.status.PENDING' });
  });

  it('distinguishes a missing run from a failed status read', () => {
    expect(bugFixRunStatus(null, null, true, false)).toMatchObject({
      labelKey: 'practicalAuthoringV2.bugFixBaseline.status.NOT_RUN',
      tone: 'neutral',
    });
    expect(bugFixRunStatus(null, null, false, true)).toMatchObject({
      labelKey: 'practicalAuthoringV2.bugFixBaseline.status.UNAVAILABLE',
      tone: 'neutral',
    });
  });
});
