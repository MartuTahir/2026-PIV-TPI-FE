import { HttpErrorResponse } from '@angular/common/http';

import {
  ApiError,
  problemSlug,
  toProblemDetails,
} from '../../../core/models/problem-details.model';

import { PublicationFreezeRejectedError } from './publication-freeze-rejected.error';
import { PublicationBaselineUnusableError } from './publication-baseline-wait';
import { challengeErrorStatus } from './challenge-error-message';

const GIT_AUTHORING_ERROR_KEYS: Readonly<Record<string, string>> = {
  PRACTICAL_PROFESSOR_GIT_NOT_CONFIGURED: 'challengeForm.errors.gitNotConfigured',
  PRACTICAL_COURSE_GIT_NOT_CONFIGURED: 'challengeForm.errors.courseGitNotConfigured',
  PRACTICAL_AUTHORING_ELIGIBILITY_UNAVAILABLE: 'challengeForm.errors.gitEligibilityUnavailable',
};

/**
 * Dictionary key for a Git authoring prerequisite refusal, or null for any other failure.
 * It branches only on the stable contract `code`, so the backend detail/title never reaches the UI.
 * @param error failure returned by a challenge request
 * @returns the key of the agreed message, or null when this is not a Git authoring refusal
 */
export function challengeGitAuthoringErrorKey(error: unknown): string | null {
  const code =
    error instanceof ApiError
      ? error.code
      : error instanceof HttpErrorResponse
        ? problemCode(error.error)
        : null;
  return code ? (GIT_AUTHORING_ERROR_KEYS[code] ?? null) : null;
}

/** Contract `code` of a raw problem body, or null when it is absent or malformed. */
function problemCode(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const code = (body as Record<string, unknown>)['code'];
  return typeof code === 'string' ? code : null;
}

/** Only dictionary keys reach the page; server messages and details never do. */
export function challengeMutationErrorKey(error: unknown, fallback: string): string {
  const status = challengeErrorStatus(error);
  if (status === 401) return 'challengeForm.errors.sessionExpired';
  if (status === 403) return 'challengeForm.errors.forbidden';
  if (status === 409 && fallback !== 'challengeForm.errors.create') {
    return 'challengeForm.errors.conflict';
  }
  return fallback;
}

/** Distinguishes a refused search from a temporary load failure in either HTTP error shape. */
export function challengeLoadErrorKey(error: unknown, namespace: string): string {
  const status = challengeErrorStatus(error);
  let reason = 'generic';
  if (status === 401) reason = 'sessionExpired';
  else if (status === 403) reason = 'forbidden';
  else if (status === 400 || status === 422) reason = 'invalidFilters';
  else if (status >= 500) reason = 'unavailable';
  else if (error instanceof HttpErrorResponse && status === 0) reason = 'network';
  return `${namespace}.errors.${reason}`;
}

/**
 * Text of each freeze diagnostic the practical service sends, in the order they are told: content the teacher
 * must fix first, then a stale read, then a run that only needs waiting.
 */
const FREEZE_DIAGNOSTIC_KEYS: readonly (readonly [string, string])[] = [
  ['COMPOSITION_NOT_PUBLISHABLE', 'teacherCatalog.publication.compositionNotPublishable'],
  ['HIDDEN_TEST_OUTSIDE_COMPONENT', 'teacherCatalog.publication.hiddenTestOutsideComponent'],
  ['HIDDEN_TEST_SYNTAX_ERROR', 'teacherCatalog.publication.hiddenTestSyntaxError'],
  ['POOL_VARIANTS_NOT_PUBLISHABLE', 'teacherCatalog.publication.poolVariantsNotPublishable'],
  ['STATEMENT_EMPTY', 'teacherCatalog.publication.statementEmpty'],
  ['BASELINE_STALE', 'teacherCatalog.publication.baselineStale'],
  ['BASELINE_NOT_READY', 'teacherCatalog.publication.baselineNotReady'],
];

/** Publication refusals name the missing content only when the response confirms that cause. */
export function challengePublicationErrorKey(error: unknown): string {
  // The baseline the publication waited for ended in a state only a change of the content fixes. INVALID means
  // opposite things per modality: no private test detects the bug, or the starter fails its regression tests.
  if (error instanceof PublicationBaselineUnusableError) {
    if (error.baselineStatus === 'FAILED') return 'teacherCatalog.publication.baselineFailed';
    return error.modality === 'REFACTORING'
      ? 'teacherCatalog.publication.refactoringBaselineInvalid'
      : 'teacherCatalog.publication.baselineInvalid';
  }
  if (error instanceof PublicationFreezeRejectedError) {
    // Each key tells the teacher what to do next: only the generic one asks to save again, because saving
    // relaunches the baseline run that a not-ready refusal is waiting for. What the teacher must fix comes
    // before what only needs waiting, so a refusal with both never asks to wait for nothing.
    const key = FREEZE_DIAGNOSTIC_KEYS.find(([code]) => error.diagnostics.includes(code))?.[1];
    return key ?? 'teacherCatalog.publication.freezeRejected';
  }
  const slug =
    error instanceof ApiError
      ? error.slug
      : error instanceof HttpErrorResponse
        ? problemSlug(toProblemDetails(error.error))
        : null;
  if (
    slug === 'incomplete-challenge' ||
    slug === 'practical-content-not-ready' ||
    slug === 'theoretical-content-not-ready'
  ) {
    return 'teacherCatalog.publication.incomplete';
  }
  const status = challengeErrorStatus(error);
  if (status === 401) return 'challengeForm.errors.sessionExpired';
  if (status === 403) {
    return error instanceof HttpErrorResponse && error.error === 'Invalid CORS request'
      ? 'teacherCatalog.publication.unavailable'
      : 'teacherCatalog.publication.forbidden';
  }
  if (status === 409 || slug === 'invalid-state-transition' || slug === 'invalid-transition') {
    return 'teacherCatalog.publication.invalidState';
  }
  if (status === 0 || status >= 500) return 'teacherCatalog.publication.unavailable';
  return 'challengeForm.errors.publish';
}
