import { describe, expect, it } from 'vitest';

import { BugFixBaseline, BugFixBaselineStatus, BugFixPreview } from './challenge-authoring.models';
import { WriteHttpError } from './write-http-error';
import {
  bugFixBaselineNotice,
  bugFixPreviewNotice,
  bugFixPreviewProblem,
  bugFixPreviewRequestProblem,
  bugFixPreviewStatus,
  bugFixRunStatus,
  bugFixSaveRequestProblem,
  bugFixSnapshotKey,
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

describe('bug-fixing save validation', () => {
  it.each(['REQUIRED', 'STALE', 'PENDING', 'INVALID', 'FAILED'])(
    'translates the authoritative %s save refusal without showing backend text',
    reason => {
      const failure = new WriteHttpError(409, 'Internal backend text', {
        code: `PRACTICAL_BUG_FIX_PREVIEW_${reason}`,
        type: undefined,
        title: undefined,
        detail: 'Internal backend text',
        retryAfter: undefined,
      });
      expect(bugFixSaveRequestProblem(failure)).toBe(
        `practicalAuthoringV2.bugFixBaseline.saveGate.${reason.toLowerCase()}`,
      );
    },
  );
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
  const COMPLETE = [
    file('src/main/java/ar/edu/utn/Main.java'),
    file('src/test/java/ar/edu/utn/visible/MainVisibleTest.java'),
    file('tests/src/test/java/ar/edu/utn/hidden/MainHiddenTest.java'),
    file('tests/grading.yml', 'version: 1'),
  ];

  it('accepts a complete draft within the backend limits', () => {
    expect(bugFixPreviewProblem(COMPLETE)).toBeNull();
  });

  it('treats a production package named tests as production code', () => {
    expect(
      bugFixPreviewProblem([file('src/main/java/com/acme/tests/Main.java'), ...COMPLETE.slice(2)]),
    ).toBeNull();
  });

  it('reads backslash separators like the backend', () => {
    expect(
      bugFixPreviewProblem([
        file('src\\main\\java\\Main.java'),
        file('tests\\src\\test\\java\\HiddenTest.java'),
        file('tests\\grading.yml', 'version: 1'),
      ]),
    ).toBeNull();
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

  it('rejects a draft without production Java files', () => {
    expect(bugFixPreviewProblem([file('README.md'), ...COMPLETE.slice(1)].slice(0, 1))).toBe(
      'practicalAuthoringV2.bugFixBaseline.previewLimits.java',
    );
    expect(bugFixPreviewProblem(COMPLETE.slice(1))).toBe(
      'practicalAuthoringV2.bugFixBaseline.previewLimits.java',
    );
  });

  it('asks for a private test and a non-empty grading configuration', () => {
    expect(bugFixPreviewProblem([COMPLETE[0], COMPLETE[1], COMPLETE[3]])).toBe(
      'practicalAuthoringV2.bugFixBaseline.previewLimits.privateTests',
    );
    expect(bugFixPreviewProblem([COMPLETE[0], COMPLETE[2]])).toBe(
      'practicalAuthoringV2.bugFixBaseline.previewLimits.grading',
    );
    expect(bugFixPreviewProblem([COMPLETE[0], COMPLETE[2], file('tests/grading.yml', '  ')])).toBe(
      'practicalAuthoringV2.bugFixBaseline.previewLimits.grading',
    );
  });
});

describe('bugFixSnapshotKey', () => {
  const a = { path: 'src/A.java', content: 'class A {}' };
  const b = { path: 'tests/grading.yml', content: 'version: 1' };

  it('ignores order and path separators but sees every edit', () => {
    const key = bugFixSnapshotKey([a, b]);

    expect(bugFixSnapshotKey([b, a])).toBe(key);
    expect(bugFixSnapshotKey([a, { ...b, path: 'tests\\grading.yml' }])).toBe(key);
    expect(bugFixSnapshotKey([a, { ...b, content: 'version: 2' }])).not.toBe(key);
    expect(bugFixSnapshotKey([a])).not.toBe(key);
  });
});

describe('bugFixPreviewNotice with visible and private tests', () => {
  const preview = (overrides: Partial<BugFixPreview>): BugFixPreview => ({
    previewId: 'p-1',
    status: 'INVALID',
    failingTests: [],
    passingTests: [],
    reason: null,
    requestedAt: '2026-10-01T12:00:00Z',
    completedAt: '2026-10-01T12:00:05Z',
    ...overrides,
  });

  it('says that only visible tests fail when no private test detects the bug', () => {
    const notice = bugFixPreviewNotice(
      preview({
        visibleTests: { failing: ['VisibleTest#a'], passing: [] },
        privateTests: { failing: [], passing: ['HiddenTest#b'] },
      }),
    );

    expect(notice?.detailKey).toBe('practicalAuthoringV2.bugFixBaseline.previewInvalidVisibleOnly');
  });

  it('keeps the generic message when every test passes', () => {
    expect(
      bugFixPreviewNotice(
        preview({
          visibleTests: { failing: [], passing: ['VisibleTest#a'] },
          privateTests: { failing: [], passing: ['HiddenTest#b'] },
        }),
      )?.detailKey,
    ).toBe('practicalAuthoringV2.bugFixBaseline.previewInvalid');
  });

  it.each([
    [
      'The original code or its tests do not compile: javac diagnostics',
      'previewCompilationFailed',
    ],
    ['No private test ran; add at least one private test', 'previewNoPrivateTests'],
    [
      'Complete draft previews require Sandbox; local execution cannot apply grading.yml',
      'previewLocalUnsupported',
    ],
  ])('explains the failed execution: %s', (reason, key) => {
    expect(bugFixPreviewNotice(preview({ status: 'FAILED', reason }))?.detailKey).toBe(
      `practicalAuthoringV2.bugFixBaseline.${key}`,
    );
  });
});

describe('bugFixPreviewRequestProblem', () => {
  it.each([
    [400, 'PRACTICAL_BUG_FIX_PREVIEW_GRADING_INVALID', 'previewGradingInvalid'],
    [503, 'PRACTICAL_BUG_FIX_PREVIEW_GRADING_UNAVAILABLE', 'previewGradingUnavailable'],
    [400, 'https://example.test/problems/bug-fix-preview-grading-invalid', 'previewGradingInvalid'],
    [400, undefined, 'previewRejected'],
    [500, undefined, 'previewRequestFailed'],
  ])('maps status %s and code %s to recovery copy', (status, code, key) => {
    const failure = new WriteHttpError(status, 'Untranslated server detail', {
      code,
      type: code,
      title: undefined,
      detail: undefined,
      retryAfter: undefined,
    });
    expect(bugFixPreviewRequestProblem(failure)).toBe(`practicalAuthoringV2.bugFixBaseline.${key}`);
  });
});
