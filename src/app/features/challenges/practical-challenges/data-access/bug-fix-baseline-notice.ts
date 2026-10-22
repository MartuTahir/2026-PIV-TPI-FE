import { BugFixBaseline, BugFixPreview } from './challenge-authoring.models';

/** How often a pending run against the original code is read again, in milliseconds. */
export const BUG_FIX_BASELINE_POLL_MS = 4000;

/** Dictionary prefix of the notices. */
const KEY = 'practicalAuthoringV2.bugFixBaseline';

export interface BugFixRunStatusView {
  readonly labelKey: string;
  readonly tone: 'primary' | 'gold' | 'success' | 'danger' | 'neutral';
  readonly appearance: 'soft' | 'outline';
}

/** Maps the most recently requested original-code or editor-preview run to localized badge data. */
export function bugFixRunStatus(
  baseline: BugFixBaseline | null,
  preview: BugFixPreview | null,
  notRun: boolean,
  loadFailed: boolean,
): BugFixRunStatusView {
  const latest = [baseline, preview]
    .filter((run): run is BugFixBaseline | BugFixPreview => run !== null)
    .sort((left, right) => Date.parse(right.requestedAt) - Date.parse(left.requestedAt))[0];

  if (!latest) {
    return {
      labelKey: `${KEY}.status.${notRun ? 'NOT_RUN' : loadFailed ? 'UNAVAILABLE' : 'NOT_RUN'}`,
      tone: 'neutral',
      appearance: 'outline',
    };
  }

  switch (latest.status) {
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

/** A toast that tells how the run of the tests against the original code ended. */
export interface BugFixBaselineNotice {
  /** Identity of what it tells: the same run and outcome is told once. */
  readonly key: string;
  readonly kind: 'success' | 'warning' | 'error';
  readonly titleKey: string;
  readonly detailKey: string;
  readonly params: Readonly<Record<string, string | number>>;
}

/**
 * What to tell the professor about the last run against the original code of a bug-fixing
 * challenge: green when the tests detect the bug, a warning when none does, an error when the run
 * or its read failed. A run still pending, or none at all, tells nothing yet.
 * @param baseline the last run, or null when there is none
 * @param loadFailed whether reading the run failed
 * @returns the notice, or null when there is nothing to tell
 */
export function bugFixBaselineNotice(
  baseline: BugFixBaseline | null,
  loadFailed: boolean,
): BugFixBaselineNotice | null {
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
export function bugFixPreviewNotice(preview: BugFixPreview | null): BugFixBaselineNotice | null {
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
      return notice(key, 'warning', 'INVALID', {});
    default:
      return {
        key,
        kind: 'error',
        titleKey: `${KEY}.previewFinished`,
        detailKey: `${KEY}.previewFailed`,
        params: {},
      };
  }
}

function notice(
  key: string,
  kind: BugFixBaselineNotice['kind'],
  outcome: string,
  params: Record<string, string | number>,
): BugFixBaselineNotice {
  return {
    key,
    kind,
    titleKey: `${KEY}.title.${outcome}`,
    detailKey: `${KEY}.body.${outcome}`,
    params,
  };
}
