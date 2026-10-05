/**
 * Pure state resolution for the teacher evidence panel.
 *
 * Keeping this logic framework-free lets the panel states be unit tested without
 * rendering the container component and without the UI kit.
 */

import { ConfidenceLabel } from './evidence-panel.models';

/**
 * Every state the evidence panel can present.
 */
export type EvidencePanelState =
  'loading' | 'forbidden' | 'not-found' | 'disabled' | 'error' | 'empty' | 'ready';

/**
 * Inputs required to resolve the panel state.
 */
export interface EvidencePanelInput {
  readonly attemptIdPresent: boolean;
  readonly summaryStatus: number | undefined;
  readonly summaryPresent: boolean;
  readonly hasSessions: boolean;
  readonly hasEvents: boolean;
  /** CON-600 slug of the failure, when there is one. Branch on this, never on the status. */
  readonly errorType: string | undefined;
}

/** CON-600 slug of a caller that may not read evidence. */
export const ACCESS_DENIED = 'access-denied';

/** CON-600 slug of an attempt whose environment is off; retryable. */
export const ASSESSMENT_DISABLED = 'assessment-disabled';

/** CON-600 slug of an attempt that does not exist. */
export const ATTEMPT_NOT_FOUND = 'attempt-not-found';

/**
 * Resolves the panel state from the current inputs, in priority order.
 *
 * Priority: no attempt id → loading → CON-600 error → empty → ready. A read is
 * branched on the CON-600 slug, never on the status or the text.
 * @param input current panel inputs
 * @returns the state the panel must present
 */
export const resolveEvidencePanelState = (input: EvidencePanelInput): EvidencePanelState => {
  if (!input.attemptIdPresent) {
    return 'not-found';
  }
  if (input.summaryStatus === undefined || !input.summaryPresent) {
    return 'loading';
  }
  if (input.summaryStatus === 403 || input.errorType === ACCESS_DENIED) {
    return 'forbidden';
  }
  if (input.errorType === ASSESSMENT_DISABLED) {
    return 'disabled';
  }
  if (input.summaryStatus === 404 || input.errorType === ATTEMPT_NOT_FOUND) {
    return 'not-found';
  }
  if (input.summaryStatus >= 500 || input.summaryStatus >= 400) {
    return 'error';
  }
  if (!input.hasSessions || !input.hasEvents) {
    return 'empty';
  }
  return 'ready';
};

/**
 * The three labels, always present, so the header can count per label even when
 * the backend omits one (DSH-002).
 */
export const ALL_CONFIDENCE_LABELS: readonly ConfidenceLabel[] = [
  'ATTESTED',
  'CORROBORATED',
  'CLIENT_REPORTED',
];

/**
 * Normalizes the confidence counts to always carry the three labels.
 * @param counts counts received from the backend
 * @returns counts with a value for every label
 */
export const normalizeConfidenceCounts = (
  counts: Readonly<Partial<Record<ConfidenceLabel, number>>>,
): Record<ConfidenceLabel, number> => ({
  ATTESTED: counts.ATTESTED ?? 0,
  CORROBORATED: counts.CORROBORATED ?? 0,
  CLIENT_REPORTED: counts.CLIENT_REPORTED ?? 0,
});
