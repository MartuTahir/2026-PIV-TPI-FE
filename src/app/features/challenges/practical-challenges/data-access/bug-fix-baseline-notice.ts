import { BugFixBaseline } from './challenge-authoring.models';

/** How often a pending run against the original code is read again, in milliseconds. */
export const BUG_FIX_BASELINE_POLL_MS = 4000;

/** Dictionary prefix of the notices. */
const KEY = 'practicalAuthoringV2.bugFixBaseline';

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
      return notice(key, 'error', 'FAILED', { reason: baseline.reason ?? '' });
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
