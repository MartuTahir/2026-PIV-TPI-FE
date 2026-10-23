import { describe, expect, it } from 'vitest';

import { BugFixBaseline, BugFixBaselineStatus, BugFixPreview } from './challenge-authoring.models';
import {
  bugFixBaselineNotice,
  bugFixPreviewNotice,
  bugFixPreviewProblem,
  bugFixPreviewStatus,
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

  it('tells with its own copy that every test passes with the editor code', () => {
    expect(
      bugFixPreviewNotice(preview('INVALID', 'Every test passes with the original code')),
    ).toMatchObject({
      kind: 'warning',
      titleKey: 'practicalAuthoringV2.bugFixBaseline.previewInvalidTitle',
      detailKey: 'practicalAuthoringV2.bugFixBaseline.previewInvalid',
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
  it('maps backend statuses to localized labels and kit tones', () => {
    expect(bugFixRunStatus(run('READY'), false, false)).toMatchObject({
      labelKey: 'practicalAuthoringV2.bugFixBaseline.status.READY',
      tone: 'success',
    });
    expect(bugFixRunStatus(run('INVALID'), false, false)).toMatchObject({
      labelKey: 'practicalAuthoringV2.bugFixBaseline.status.INVALID',
      tone: 'gold',
    });
    expect(bugFixRunStatus(run('FAILED'), false, false)).toMatchObject({
      labelKey: 'practicalAuthoringV2.bugFixBaseline.status.FAILED',
      tone: 'danger',
    });
    expect(bugFixRunStatus(run('PENDING'), false, false)).toMatchObject({
      labelKey: 'practicalAuthoringV2.bugFixBaseline.status.PENDING',
      tone: 'primary',
    });
  });

  it('distinguishes a missing run from a failed status read', () => {
    expect(bugFixRunStatus(null, true, false)).toMatchObject({
      labelKey: 'practicalAuthoringV2.bugFixBaseline.status.NOT_RUN',
      tone: 'neutral',
    });
    expect(bugFixRunStatus(null, false, true)).toMatchObject({
      labelKey: 'practicalAuthoringV2.bugFixBaseline.status.UNAVAILABLE',
      tone: 'neutral',
    });
  });
});

describe('bugFixPreviewStatus', () => {
  const preview = (status: BugFixBaselineStatus): BugFixPreview => ({
    previewId: 'preview-1',
    status,
    failingTests: [],
    passingTests: [],
    reason: null,
    requestedAt: '2026-10-21T12:01:00Z',
    completedAt: null,
  });

  it('shows the draft preview apart, without a badge when none was run', () => {
    expect(bugFixPreviewStatus(null, false)).toBeNull();
    expect(bugFixPreviewStatus(preview('READY'), false)).toMatchObject({
      labelKey: 'practicalAuthoringV2.bugFixBaseline.status.READY',
      tone: 'success',
    });
  });

  it('says the preview is unavailable when its read failed', () => {
    expect(bugFixPreviewStatus(null, true)).toMatchObject({
      labelKey: 'practicalAuthoringV2.bugFixBaseline.status.UNAVAILABLE',
      tone: 'neutral',
    });
  });
});

describe('bugFixPreviewProblem', () => {
  const file = (path: string, content = 'class A {}'): { path: string; content: string } => ({
    path,
    content,
  });

  it('accepts Java sources within the backend limits', () => {
    expect(bugFixPreviewProblem([file('src/A.java'), file('README.md')])).toBeNull();
  });

  it('rejects no files or more than 100', () => {
    expect(bugFixPreviewProblem([])).toBe(
      'practicalAuthoringV2.bugFixBaseline.previewLimits.files',
    );
    expect(
      bugFixPreviewProblem(Array.from({ length: 101 }, (_, index) => file(`src/A${index}.java`))),
    ).toBe('practicalAuthoringV2.bugFixBaseline.previewLimits.files');
  });

  it('rejects more than 512 KiB of UTF-8 source', () => {
    expect(bugFixPreviewProblem([file('src/A.java', 'ñ'.repeat(256 * 1024 + 1))])).toBe(
      'practicalAuthoringV2.bugFixBaseline.previewLimits.size',
    );
  });

  it('rejects a draft without Java files', () => {
    expect(bugFixPreviewProblem([file('README.md')])).toBe(
      'practicalAuthoringV2.bugFixBaseline.previewLimits.java',
    );
  });
});
