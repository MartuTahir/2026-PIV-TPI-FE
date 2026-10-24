import { describe, expect, it } from 'vitest';

import {
  RefactoringBaseline,
  RefactoringBaselineStatus,
  RefactoringMetrics,
  RefactoringPreview,
} from './challenge-authoring.models';
import {
  refactoringBaselineNotice,
  refactoringMetricsComparison,
  refactoringPreviewNotice,
  refactoringPreviewProblem,
  refactoringPreviewStatus,
  refactoringRunStatus,
} from './refactoring-baseline-notice';

const METRICS: RefactoringMetrics = {
  complexityScore: 45,
  styleScore: 70,
  cyclomaticComplexity: 12,
  maxNestingDepth: 3,
  complexityIssueCount: 4,
  styleIssueCount: 1,
};

const DRAFT_METRICS: RefactoringMetrics = {
  complexityScore: 52.5,
  styleScore: 70,
  cyclomaticComplexity: 10,
  maxNestingDepth: 3,
  complexityIssueCount: 2,
  styleIssueCount: 1,
};

const baseline = (
  status: RefactoringBaselineStatus,
  overrides: Partial<RefactoringBaseline> = {},
): RefactoringBaseline => ({
  baselineId: 'baseline-1',
  status,
  templateCommitSha: 'a'.repeat(40),
  testsCommitSha: 'b'.repeat(40),
  failingTests: [],
  passingTests: ['ar.edu.utn.MainTest#works'],
  metrics: METRICS,
  reason: null,
  requestedAt: '2026-10-21T12:00:00Z',
  completedAt: null,
  ...overrides,
});

const preview = (
  status: RefactoringBaselineStatus,
  overrides: Partial<RefactoringPreview> = {},
): RefactoringPreview => ({
  previewId: 'preview-1',
  status,
  metrics: DRAFT_METRICS,
  baselineMetrics: METRICS,
  complexityImprovementPct: 16.67,
  styleRegressionPct: 0,
  minComplexityImprovementPct: 10,
  maxStyleRegressionPct: 0,
  failingTests: [],
  passingTests: ['ar.edu.utn.MainTest#works'],
  reason: null,
  requestedAt: '2026-10-21T12:00:00Z',
  completedAt: null,
  ...overrides,
});

describe('refactoringBaselineNotice', () => {
  it('tells in green that the starter is valid and its metrics are frozen', () => {
    expect(refactoringBaselineNotice(baseline('READY'), false)).toEqual({
      key: 'baseline-1:READY',
      kind: 'success',
      titleKey: 'practicalAuthoringV2.refactoringBaseline.title.READY',
      detailKey: 'practicalAuthoringV2.refactoringBaseline.body.READY',
      params: { passing: 1, failing: 0 },
    });
  });

  it('warns when the suite or the analyzer rejects the starter', () => {
    expect(refactoringBaselineNotice(baseline('INVALID'), false)).toMatchObject({
      key: 'baseline-1:INVALID',
      kind: 'warning',
      titleKey: 'practicalAuthoringV2.refactoringBaseline.title.INVALID',
    });
  });

  it('reports a failed run with its detail and a failed read', () => {
    expect(
      refactoringBaselineNotice(baseline('FAILED', { reason: 'does not compile' }), false),
    ).toMatchObject({
      kind: 'error',
      detailKey: 'practicalAuthoringV2.refactoringBaseline.body.FAILED',
      params: {},
    });
    expect(refactoringBaselineNotice(null, true)).toMatchObject({
      key: 'LOAD_FAILED',
      kind: 'error',
      titleKey: 'practicalAuthoringV2.refactoringBaseline.title.LOAD_FAILED',
    });
  });

  it('tells nothing while the run is pending or when there is none', () => {
    expect(refactoringBaselineNotice(baseline('PENDING'), false)).toBeNull();
    expect(refactoringBaselineNotice(null, false)).toBeNull();
  });
});

describe('refactoringPreviewNotice', () => {
  it('tells in green how many regression tests pass with the draft', () => {
    expect(refactoringPreviewNotice(preview('READY'))).toEqual({
      key: 'preview-1:READY',
      kind: 'success',
      titleKey: 'practicalAuthoringV2.refactoringBaseline.previewFinished',
      detailKey: 'practicalAuthoringV2.refactoringBaseline.previewSummary',
      params: { passing: 1, failing: 0 },
    });
  });

  it('warns with its own copy when the draft does not pass the suite', () => {
    expect(
      refactoringPreviewNotice(preview('INVALID', { failingTests: ['T#fails'] })),
    ).toMatchObject({
      key: 'preview-1:INVALID',
      kind: 'warning',
      titleKey: 'practicalAuthoringV2.refactoringBaseline.previewInvalidTitle',
      detailKey: 'practicalAuthoringV2.refactoringBaseline.previewInvalid',
      params: {},
    });
  });

  it('uses localized generic copy for execution failures', () => {
    expect(
      refactoringPreviewNotice(preview('FAILED', { reason: 'Compilation failed' })),
    ).toMatchObject({
      kind: 'error',
      titleKey: 'practicalAuthoringV2.refactoringBaseline.previewFailedTitle',
      detailKey: 'practicalAuthoringV2.refactoringBaseline.previewFailed',
      params: {},
    });
  });

  it('tells nothing while the preview is pending or when there is none', () => {
    expect(refactoringPreviewNotice(preview('PENDING'))).toBeNull();
    expect(refactoringPreviewNotice(null)).toBeNull();
  });
});

describe('refactoringRunStatus', () => {
  it('maps backend statuses to localized labels and kit tones', () => {
    expect(refactoringRunStatus(baseline('READY'), false, false)).toMatchObject({
      labelKey: 'practicalAuthoringV2.refactoringBaseline.status.READY',
      tone: 'success',
    });
    expect(refactoringRunStatus(baseline('INVALID'), false, false)).toMatchObject({
      labelKey: 'practicalAuthoringV2.refactoringBaseline.status.INVALID',
      tone: 'gold',
    });
    expect(refactoringRunStatus(baseline('FAILED'), false, false)).toMatchObject({
      labelKey: 'practicalAuthoringV2.refactoringBaseline.status.FAILED',
      tone: 'danger',
    });
    expect(refactoringRunStatus(baseline('PENDING'), false, false)).toMatchObject({
      labelKey: 'practicalAuthoringV2.refactoringBaseline.status.PENDING',
      tone: 'primary',
    });
  });

  it('distinguishes a missing run from a failed status read', () => {
    expect(refactoringRunStatus(null, true, false)).toMatchObject({
      labelKey: 'practicalAuthoringV2.refactoringBaseline.status.NOT_RUN',
      tone: 'neutral',
    });
    expect(refactoringRunStatus(null, false, true)).toMatchObject({
      labelKey: 'practicalAuthoringV2.refactoringBaseline.status.UNAVAILABLE',
      tone: 'neutral',
    });
  });

  it('shows a pending run while a save waits for its own validation', () => {
    expect(refactoringRunStatus(null, false, false, true)).toMatchObject({
      labelKey: 'practicalAuthoringV2.refactoringBaseline.status.PENDING',
      tone: 'primary',
    });
  });
});

describe('refactoringPreviewStatus', () => {
  it('shows the draft preview apart, without a badge when none was run', () => {
    expect(refactoringPreviewStatus(null, false)).toBeNull();
    expect(refactoringPreviewStatus(preview('READY'), false)).toMatchObject({
      labelKey: 'practicalAuthoringV2.refactoringBaseline.draftStatus.READY',
      tone: 'success',
    });
  });

  it('says the preview is unavailable when its read failed', () => {
    expect(refactoringPreviewStatus(null, true)).toMatchObject({
      labelKey: 'practicalAuthoringV2.refactoringBaseline.status.UNAVAILABLE',
      tone: 'neutral',
    });
  });
});

describe('refactoringPreviewProblem', () => {
  const file = (path: string, content = 'class A {}'): { path: string; content: string } => ({
    path,
    content,
  });

  it('accepts Java sources within the backend limits', () => {
    expect(refactoringPreviewProblem([file('src/A.java'), file('README.md')])).toBeNull();
  });

  it('rejects no files or more than 100', () => {
    expect(refactoringPreviewProblem([])).toBe(
      'practicalAuthoringV2.refactoringBaseline.previewLimits.files',
    );
    expect(
      refactoringPreviewProblem(
        Array.from({ length: 101 }, (_, index) => file(`src/A${index}.java`)),
      ),
    ).toBe('practicalAuthoringV2.refactoringBaseline.previewLimits.files');
  });

  it('rejects more than 512 KiB of UTF-8 source', () => {
    expect(refactoringPreviewProblem([file('src/A.java', 'ñ'.repeat(256 * 1024 + 1))])).toBe(
      'practicalAuthoringV2.refactoringBaseline.previewLimits.size',
    );
  });

  it('rejects a draft without Java files', () => {
    expect(refactoringPreviewProblem([file('README.md')])).toBe(
      'practicalAuthoringV2.refactoringBaseline.previewLimits.java',
    );
  });
});

describe('refactoringMetricsComparison', () => {
  it('reports no metrics until a baseline or a preview exists', () => {
    const comparison = refactoringMetricsComparison(null, null);

    expect(comparison.hasMetrics).toBe(false);
    expect(comparison.rows.map(row => row.key)).toEqual([
      'complexityScore',
      'styleScore',
      'cyclomaticComplexity',
      'maxNestingDepth',
      'complexityIssueCount',
      'styleIssueCount',
    ]);
    expect(comparison.rows.every(row => row.baseline === null && row.draft === null)).toBe(true);
    expect(comparison.complexityImprovementPct).toBeNull();
    expect(comparison.complexityImprovementMet).toBeNull();
    expect(comparison.styleRegressionMet).toBeNull();
  });

  it('uses the saved baseline metrics when there is no preview yet', () => {
    const comparison = refactoringMetricsComparison(baseline('READY'), null);

    expect(comparison.hasMetrics).toBe(true);
    expect(comparison.rows.find(row => row.key === 'complexityScore')?.baseline).toBe(45);
    expect(comparison.rows.every(row => row.draft === null)).toBe(true);
    expect(comparison.complexityImprovementMet).toBeNull();
  });

  it('lets the preview baseline win and compares the draft against the thresholds', () => {
    const comparison = refactoringMetricsComparison(
      baseline('READY', { metrics: { ...METRICS, complexityScore: 20 } }),
      preview('READY'),
    );

    expect(comparison.rows.find(row => row.key === 'complexityScore')?.baseline).toBe(45);
    expect(comparison.rows.find(row => row.key === 'complexityScore')?.draft).toBe(52.5);
    expect(comparison.complexityImprovementPct).toBe(16.67);
    expect(comparison.minComplexityImprovementPct).toBe(10);
    expect(comparison.complexityImprovementMet).toBe(true);
    expect(comparison.styleRegressionPct).toBe(0);
    expect(comparison.maxStyleRegressionPct).toBe(0);
    expect(comparison.styleRegressionMet).toBe(true);
  });

  it('marks a draft that misses the policy thresholds', () => {
    const comparison = refactoringMetricsComparison(
      null,
      preview('READY', {
        complexityImprovementPct: 4,
        styleRegressionPct: 3,
        minComplexityImprovementPct: 10,
        maxStyleRegressionPct: 2,
      }),
    );

    expect(comparison.complexityImprovementMet).toBe(false);
    expect(comparison.styleRegressionMet).toBe(false);
  });

  it('cannot evaluate a threshold the backend did not report', () => {
    const comparison = refactoringMetricsComparison(
      null,
      preview('PENDING', {
        complexityImprovementPct: null,
        minComplexityImprovementPct: null,
        styleRegressionPct: null,
        maxStyleRegressionPct: null,
      }),
    );

    expect(comparison.complexityImprovementMet).toBeNull();
    expect(comparison.styleRegressionMet).toBeNull();
  });
});
