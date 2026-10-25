import {
  RefactoringBaseline,
  RefactoringMetrics,
  RefactoringPreview,
} from './challenge-authoring.models';
import { httpStatus } from './attempt-workspace.state';
import { WorkspaceFileDto } from './practical-challenges.models';
import { WriteHttpError } from './write-http-error';

/** How often a pending refactoring run is read again, in milliseconds. */
export const REFACTORING_BASELINE_POLL_MS = 4000;

/** How often a slow or stuck refactoring run is read again, in milliseconds. */
export const REFACTORING_BASELINE_SLOW_POLL_MS = 30000;

/** From this point the run is slow: keep the last value and warn instead of failing the read. */
export const REFACTORING_BASELINE_DELAY_MS = 5 * 60 * 1000;

/** From this point polling slows down; the backend may still answer until its own deadline. */
export const REFACTORING_BASELINE_TIMEOUT_MS = 11 * 60 * 1000;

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
 * @param delayed whether the run has been pending for longer than usual
 * @param stale whether the run belongs to different commits than the editor
 * @returns the badge of the saved baseline
 */
export function refactoringRunStatus(
  baseline: RefactoringBaseline | null,
  notRun: boolean,
  loadFailed: boolean,
  awaitingRun = false,
  delayed = false,
  stale = false,
): RefactoringRunStatusView {
  if (awaitingRun && !loadFailed) {
    return delayed ? pendingDelayedView() : statusView('PENDING');
  }
  if (!baseline) {
    return {
      labelKey: `${KEY}.status.${loadFailed && !notRun ? 'UNAVAILABLE' : 'NOT_RUN'}`,
      tone: 'neutral',
      appearance: 'outline',
    };
  }
  if (stale) return staleView();
  if (baseline.status === 'PENDING' && delayed) return pendingDelayedView();
  return statusView(baseline.status);
}

function pendingDelayedView(): RefactoringRunStatusView {
  return { labelKey: `${KEY}.status.PENDING_DELAYED`, tone: 'gold', appearance: 'soft' };
}

function staleView(): RefactoringRunStatusView {
  return { labelKey: `${KEY}.status.STALE`, tone: 'gold', appearance: 'soft' };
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

/**
 * Whether the saved run was computed for the commits the editor is showing. A missing commit on
 * either side (headers not read, legacy response) is not treated as a mismatch.
 * @param baseline the saved run
 * @param mainCommitSha the current main commit, when known
 * @param testsCommitSha the current tests commit, when known
 * @returns whether the run still describes the current template
 */
export function refactoringBaselineMatchesCommits(
  baseline: Pick<RefactoringBaseline, 'templateCommitSha' | 'testsCommitSha'>,
  mainCommitSha: string | null,
  testsCommitSha: string | null,
): boolean {
  if (mainCommitSha && baseline.templateCommitSha !== mainCommitSha) return false;
  if (testsCommitSha && baseline.testsCommitSha !== testsCommitSha) return false;
  return true;
}

/** Normalizes the stable code of a Practical write failure. */
function problemCode(failure: unknown): string | undefined {
  if (!(failure instanceof WriteHttpError)) return undefined;
  return (failure.code ?? failure.type)?.split('/').pop()?.toUpperCase().replaceAll('-', '_');
}

/**
 * Maps the save refusals that depend on a refactoring template to their own copy, so the
 * professor is told about the policy manifest instead of the bug-fixing grading file.
 * @param failure the rejected save
 * @returns the dictionary key, or undefined when another mapper owns it
 */
export function refactoringSaveRequestProblem(failure: unknown): string | undefined {
  const code = problemCode(failure)?.replace(/^PRACTICAL_/, '');
  switch (code) {
    case 'CHALLENGE_CONTENT_INCOMPLETE':
    case 'INCOMPLETE_CHALLENGE_CONTENT':
      return `${KEY}.saveIncomplete`;
    default:
      return undefined;
  }
}

/**
 * Maps the refusals of a new baseline run to recovery instructions that name the real cause.
 * @param failure the rejected run request
 * @returns the dictionary key of the message
 */
export function refactoringRunRequestProblem(failure: unknown): string {
  const code = problemCode(failure)?.replace(/^PRACTICAL_/, '');
  switch (code) {
    case 'REFACTORING_TEMPLATE_NOT_SAVED':
      return `${KEY}.runTemplateNotSaved`;
    case 'REFACTORING_BASELINE_FORBIDDEN':
      return `${KEY}.runForbidden`;
    case 'NOT_REFACTORING_CHALLENGE':
      return `${KEY}.runNotRefactoring`;
    case 'REFACTORING_BASELINE_NOT_FOUND':
      return `${KEY}.runNotFound`;
    default:
      break;
  }
  if (httpStatus(failure) === 403) return `${KEY}.runForbidden`;
  if (httpStatus(failure) === 409) return `${KEY}.runConflict`;
  return `${KEY}.rerunFailed`;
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
 * @param stale whether the run belongs to different commits than the editor
 * @param forbidden whether the caller may not read the run
 * @returns the notice, or null when there is nothing to tell
 */
export function refactoringBaselineNotice(
  baseline: RefactoringBaseline | null,
  loadFailed: boolean,
  stale = false,
  forbidden = false,
): RefactoringBaselineNotice | null {
  if (forbidden) {
    return notice('FORBIDDEN', 'warning', 'FORBIDDEN', {});
  }
  if (loadFailed) {
    return notice('LOAD_FAILED', 'error', 'LOAD_FAILED', {});
  }
  if (baseline && stale) {
    return notice(`${baseline.baselineId}:STALE`, 'warning', 'STALE', {});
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
