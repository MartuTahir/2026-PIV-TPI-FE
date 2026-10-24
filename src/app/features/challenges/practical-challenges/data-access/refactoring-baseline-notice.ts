import {
  RefactoringBaseline,
  RefactoringMetrics,
  RefactoringPreview,
} from './challenge-authoring.models';
import { WorkspaceFileDto } from './practical-challenges.models';

/** How often a pending refactoring run is read again, in milliseconds. */
export const REFACTORING_BASELINE_POLL_MS = 4000;

/** Stop waiting after five minutes and let the professor retry a missing or stuck run. */
export const REFACTORING_BASELINE_TIMEOUT_MS = 5 * 60 * 1000;

/** Most files a refactoring draft preview may send, as the backend accepts them. */
export const REFACTORING_PREVIEW_MAX_FILES = 100;

/** Most UTF-8 bytes of source a refactoring draft preview may send. */
export const REFACTORING_PREVIEW_MAX_BYTES = 512 * 1024;

/** Dictionary prefix of the notices. */
const KEY = 'practicalAuthoringV2.refactoringBaseline';

export interface RefactoringRunStatusView {
  readonly labelKey: string;
  readonly tone: 'primary' | 'gold' | 'success' | 'danger' | 'neutral';
  readonly appearance: 'soft' | 'outline';
}

/**
 * Maps the saved baseline (the run against the starter that opens the attempts) to localized badge
 * data. A draft preview never changes it: the backend keeps both apart.
 * @param baseline the last saved run, or null when there is none
 * @param notRun whether the template was never saved, so there is no run
 * @param loadFailed whether reading the run failed
 * @param awaitingRun whether a save or retry is still waiting for its own run
 * @returns the badge of the saved baseline
 */
export function refactoringRunStatus(
  baseline: RefactoringBaseline | null,
  notRun: boolean,
  loadFailed: boolean,
  awaitingRun = false,
): RefactoringRunStatusView {
  if (awaitingRun && !loadFailed) return statusView('PENDING');
  if (!baseline) {
    return {
      labelKey: `${KEY}.status.${loadFailed && !notRun ? 'UNAVAILABLE' : 'NOT_RUN'}`,
      tone: 'neutral',
      appearance: 'outline',
    };
  }
  return statusView(baseline.status);
}

/**
 * Maps the last preview of the draft to localized badge data, apart from the saved baseline.
 * @param preview the last preview, or null when there is none
 * @param loadFailed whether reading the preview failed
 * @returns the badge of the draft preview, or null when no preview was requested
 */
export function refactoringPreviewStatus(
  preview: RefactoringPreview | null,
  loadFailed: boolean,
): RefactoringRunStatusView | null {
  if (loadFailed) {
    return { labelKey: `${KEY}.status.UNAVAILABLE`, tone: 'neutral', appearance: 'outline' };
  }
  return preview ? previewStatusView(preview.status) : null;
}

function statusView(status: RefactoringBaseline['status']): RefactoringRunStatusView {
  switch (status) {
    case 'PENDING':
      return { labelKey: `${KEY}.status.PENDING`, tone: 'primary', appearance: 'soft' };
    case 'READY':
      return { labelKey: `${KEY}.status.READY`, tone: 'success', appearance: 'soft' };
    case 'INVALID':
      return { labelKey: `${KEY}.status.INVALID`, tone: 'gold', appearance: 'soft' };
    case 'FAILED':
      return { labelKey: `${KEY}.status.FAILED`, tone: 'danger', appearance: 'soft' };
  }
}

/** The draft preview names the same states with labels that agree with "borrador". */
function previewStatusView(status: RefactoringPreview['status']): RefactoringRunStatusView {
  const view = statusView(status);
  return { ...view, labelKey: `${KEY}.draftStatus.${status}` };
}

/**
 * Checks a draft preview against the limits the backend enforces, so the professor is told what to
 * change instead of a generic failure: between 1 and 100 files, at most 512 KiB of source and at
 * least one Java file.
 * @param files the draft files the preview would send
 * @returns the dictionary key of the problem, or null when the backend accepts the files
 */
export function refactoringPreviewProblem(files: readonly WorkspaceFileDto[]): string | null {
  if (files.length === 0 || files.length > REFACTORING_PREVIEW_MAX_FILES) {
    return `${KEY}.previewLimits.files`;
  }
  const encoder = new TextEncoder();
  const bytes = files.reduce((total, file) => total + encoder.encode(file.content).length, 0);
  if (bytes > REFACTORING_PREVIEW_MAX_BYTES) return `${KEY}.previewLimits.size`;
  return files.some(file => file.path.endsWith('.java')) ? null : `${KEY}.previewLimits.java`;
}

/** One metric value shown next to its baseline and draft counterparts. */
export interface RefactoringMetricRow {
  readonly key: keyof RefactoringMetrics;
  readonly baseline: number | null;
  readonly draft: number | null;
}

/** Baseline, draft, delta and thresholds of a refactoring preview, ready for the panel. */
export interface RefactoringMetricsComparison {
  /** Whether any metrics are available to show. */
  readonly hasMetrics: boolean;
  /** Raw values, baseline against the draft. */
  readonly rows: readonly RefactoringMetricRow[];
  /** Percentage the draft improved complexity, or null without a preview. */
  readonly complexityImprovementPct: number | null;
  /** Percentage the draft regressed style, or null without a preview. */
  readonly styleRegressionPct: number | null;
  /** Policy minimum complexity improvement, or null without a preview. */
  readonly minComplexityImprovementPct: number | null;
  /** Policy maximum style regression, or null without a preview. */
  readonly maxStyleRegressionPct: number | null;
  /** Whether the draft meets the complexity threshold; null when it cannot be evaluated. */
  readonly complexityImprovementMet: boolean | null;
  /** Whether the draft stays within the style threshold; null when it cannot be evaluated. */
  readonly styleRegressionMet: boolean | null;
}

const METRIC_KEYS: readonly (keyof RefactoringMetrics)[] = [
  'complexityScore',
  'styleScore',
  'cyclomaticComplexity',
  'maxNestingDepth',
  'complexityIssueCount',
  'styleIssueCount',
];

/**
 * Builds the comparison the authoring panel shows: the frozen baseline metrics, the draft metrics,
 * the percentage delta and the policy thresholds. A preview carries its own copy of the baseline
 * metrics, so it wins over the saved run when both exist.
 * @param baseline the saved run, or null when there is none
 * @param preview the last draft preview, or null when there is none
 * @returns the comparison, with nulls where no preview has answered yet
 */
export function refactoringMetricsComparison(
  baseline: RefactoringBaseline | null,
  preview: RefactoringPreview | null,
): RefactoringMetricsComparison {
  const baselineMetrics = preview?.baselineMetrics ?? baseline?.metrics ?? null;
  const draftMetrics = preview?.metrics ?? null;
  const rows = METRIC_KEYS.map(key => ({
    key,
    baseline: baselineMetrics ? baselineMetrics[key] : null,
    draft: draftMetrics ? draftMetrics[key] : null,
  }));
  const complexityImprovementPct = preview?.complexityImprovementPct ?? null;
  const styleRegressionPct = preview?.styleRegressionPct ?? null;
  const minComplexityImprovementPct = preview?.minComplexityImprovementPct ?? null;
  const maxStyleRegressionPct = preview?.maxStyleRegressionPct ?? null;
  return {
    hasMetrics: !!baselineMetrics || !!draftMetrics,
    rows,
    complexityImprovementPct,
    styleRegressionPct,
    minComplexityImprovementPct,
    maxStyleRegressionPct,
    complexityImprovementMet:
      complexityImprovementPct === null || minComplexityImprovementPct === null
        ? null
        : complexityImprovementPct >= minComplexityImprovementPct,
    styleRegressionMet:
      styleRegressionPct === null || maxStyleRegressionPct === null
        ? null
        : styleRegressionPct <= maxStyleRegressionPct,
  };
}

/** A toast that tells how the run against the starter ended. */
export interface RefactoringBaselineNotice {
  /** Identity of what it tells: the same run and outcome is told once. */
  readonly key: string;
  readonly kind: 'success' | 'warning' | 'error';
  readonly titleKey: string;
  readonly detailKey: string;
  readonly params: Readonly<Record<string, string | number>>;
}

/**
 * What to tell the professor about the last run against the starter of a refactoring challenge:
 * green when the starter is valid, a warning when the suite or the analyzer rejects it, an error
 * when the run or its read failed. A run still pending, or none at all, tells nothing yet.
 * @param baseline the last run, or null when there is none
 * @param loadFailed whether reading the run failed
 * @returns the notice, or null when there is nothing to tell
 */
export function refactoringBaselineNotice(
  baseline: RefactoringBaseline | null,
  loadFailed: boolean,
): RefactoringBaselineNotice | null {
  if (loadFailed) {
    return notice('LOAD_FAILED', 'error', 'LOAD_FAILED', {});
  }
  if (!baseline || baseline.status === 'PENDING') return null;
  const key = `${baseline.baselineId}:${baseline.status}`;
  switch (baseline.status) {
    case 'READY':
      return notice(key, 'success', 'READY', {
        passing: baseline.passingTests.length,
        failing: baseline.failingTests.length,
      });
    case 'INVALID':
      return notice(key, 'warning', 'INVALID', {});
    default:
      return notice(key, 'error', 'FAILED', {});
  }
}

/** Uses app translations for preview outcomes instead of displaying backend-owned reason text. */
export function refactoringPreviewNotice(
  preview: RefactoringPreview | null,
): RefactoringBaselineNotice | null {
  if (!preview || preview.status === 'PENDING') return null;
  const key = `${preview.previewId}:${preview.status}`;
  switch (preview.status) {
    case 'READY':
      return {
        key,
        kind: 'success',
        titleKey: `${KEY}.previewFinished`,
        detailKey: `${KEY}.previewSummary`,
        params: { passing: preview.passingTests.length, failing: preview.failingTests.length },
      };
    case 'INVALID':
      return {
        key,
        kind: 'warning',
        titleKey: `${KEY}.previewInvalidTitle`,
        detailKey: `${KEY}.previewInvalid`,
        params: {},
      };
    default:
      return {
        key,
        kind: 'error',
        titleKey: `${KEY}.previewFailedTitle`,
        detailKey: `${KEY}.previewFailed`,
        params: {},
      };
  }
}

function notice(
  key: string,
  kind: RefactoringBaselineNotice['kind'],
  outcome: string,
  params: Record<string, string | number>,
): RefactoringBaselineNotice {
  return {
    key,
    kind,
    titleKey: `${KEY}.title.${outcome}`,
    detailKey: `${KEY}.body.${outcome}`,
    params,
  };
}
