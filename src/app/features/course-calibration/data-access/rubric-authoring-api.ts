import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { PLATFORM_SCOPE } from './authoring-scope';
import { failureAnswer } from './calibration.models';
import { coursePath, idempotent, QUIET_WIRE } from './course-calibration-api';
import {
  AUTHORING_ERROR_CODES,
  AuthoringDimensionInput,
  AuthoringErrorCode,
  GoldenCasesBundle,
  GoldenCasesExternalTemplate,
  GoldenCasesExternalValidation,
  GoldenCasesProposalInput,
  GoldenSetConfirmation,
  GoldenSetConfirmationInput,
  PreflightResult,
  RubricAssistInput,
  RubricAssistJob,
  RubricAuthoringLock,
  RubricBundle,
  RubricBundleConfirmation,
  RubricBundleConfirmationInput,
  RubricBundleError,
  RubricExternalTemplate,
  RubricExternalValidation,
  RubricPromptPreview,
} from './rubric-authoring.models';

/**
 * Rubric authoring of a course (`/courses/{courseId}/rubric-authoring/*`): the suggested prompt,
 * the copy-and-paste template for another AI, the platform AI jobs and the confirmation that saves
 * everything and starts the calibration. Every screen explains its own failures, so all requests
 * go without the global error toast. A 404 means the server has the feature switched off.
 *
 * Every method takes a scope: a course id, or `PLATFORM_SCOPE` for the admin, whose same routes hang
 * from `/admin/rubric-authoring/*` and save the institutional template (llm-service P8).
 */
@Injectable({ providedIn: 'root' })
export class RubricAuthoringService {
  private readonly http = inject(HttpGenericService);

  private path(courseId: string, rest: string): string {
    return courseId === PLATFORM_SCOPE
      ? `/llm/admin/rubric-authoring/${rest}`
      : `${coursePath(courseId)}/rubric-authoring/${rest}`;
  }

  previewPrompt(
    courseId: string,
    dimensions: AuthoringDimensionInput[],
    caseCount: number,
  ): Observable<RubricPromptPreview> {
    return this.http.post<RubricPromptPreview>(
      this.path(courseId, 'prompt-previews'),
      { dimensions, case_count: caseCount },
      QUIET_WIRE,
    );
  }

  externalTemplate(
    courseId: string,
    input: { dimensions: AuthoringDimensionInput[]; userPrompt: string; caseCount: number },
  ): Observable<RubricExternalTemplate> {
    return this.http.post<RubricExternalTemplate>(
      this.path(courseId, 'external-templates'),
      {
        dimensions: input.dimensions,
        user_prompt: input.userPrompt,
        case_count: input.caseCount,
      },
      QUIET_WIRE,
    );
  }

  validateExternal(
    courseId: string,
    dimensions: AuthoringDimensionInput[],
    pastedText: string,
  ): Observable<RubricExternalValidation> {
    return this.http.post<RubricExternalValidation>(
      this.path(courseId, 'external-validations'),
      { dimensions, pasted_text: pastedText },
      QUIET_WIRE,
    );
  }

  requestPreflight(
    courseId: string,
    input: RubricAssistInput,
    idempotencyKey: string,
  ): Observable<RubricAssistJob<PreflightResult>> {
    return this.http.post<RubricAssistJob<PreflightResult>>(
      this.path(courseId, 'preflights'),
      input,
      idempotent(idempotencyKey, QUIET_WIRE),
    );
  }

  preflight(courseId: string, id: string): Observable<RubricAssistJob<PreflightResult>> {
    return this.http.get<RubricAssistJob<PreflightResult>>(
      this.path(courseId, `preflights/${encodeURIComponent(id)}`),
      QUIET_WIRE,
    );
  }

  requestProposal(
    courseId: string,
    input: RubricAssistInput,
    idempotencyKey: string,
  ): Observable<RubricAssistJob<RubricBundle>> {
    return this.http.post<RubricAssistJob<RubricBundle>>(
      this.path(courseId, 'proposals'),
      input,
      idempotent(idempotencyKey, QUIET_WIRE),
    );
  }

  proposal(courseId: string, id: string): Observable<RubricAssistJob<RubricBundle>> {
    return this.http.get<RubricAssistJob<RubricBundle>>(
      this.path(courseId, `proposals/${encodeURIComponent(id)}`),
      QUIET_WIRE,
    );
  }

  lock(courseId: string): Observable<RubricAuthoringLock> {
    return this.http.get<RubricAuthoringLock>(this.path(courseId, 'lock'), QUIET_WIRE);
  }

  /** One transaction: nothing is created when it fails. The same key replays the first answer. */
  confirm(
    courseId: string,
    input: RubricBundleConfirmationInput,
    idempotencyKey: string,
  ): Observable<RubricBundleConfirmation> {
    return this.http.post<RubricBundleConfirmation>(
      this.path(courseId, 'confirmations'),
      input,
      idempotent(idempotencyKey, QUIET_WIRE),
    );
  }

  private casesPath(courseId: string, rubricVersionId: string, rest: string): string {
<<<<<<< HEAD
    return `${coursePath(courseId)}/rubric-packs/${encodeURIComponent(rubricVersionId)}/golden-set-authoring/${rest}`;
  }

  /** New test cases with AI for a published rubric: the prompt already loaded with the rubric. */
  previewCasesPrompt(
    courseId: string,
    rubricVersionId: string,
    caseCount: number,
  ): Observable<RubricPromptPreview> {
    return this.http.post<RubricPromptPreview>(
      this.casesPath(courseId, rubricVersionId, 'prompt-previews'),
      { case_count: caseCount },
      QUIET_WIRE,
    );
  }

  casesExternalTemplate(
    courseId: string,
    rubricVersionId: string,
    userPrompt: string,
    caseCount: number,
  ): Observable<GoldenCasesExternalTemplate> {
    return this.http.post<GoldenCasesExternalTemplate>(
      this.casesPath(courseId, rubricVersionId, 'external-templates'),
      { user_prompt: userPrompt, case_count: caseCount },
      QUIET_WIRE,
    );
  }

  validateCasesExternal(
    courseId: string,
    rubricVersionId: string,
    pastedText: string,
  ): Observable<GoldenCasesExternalValidation> {
    return this.http.post<GoldenCasesExternalValidation>(
      this.casesPath(courseId, rubricVersionId, 'external-validations'),
      { pasted_text: pastedText },
      QUIET_WIRE,
    );
  }

  requestCasesProposal(
    courseId: string,
    rubricVersionId: string,
    input: GoldenCasesProposalInput,
    idempotencyKey: string,
  ): Observable<RubricAssistJob<GoldenCasesBundle>> {
    return this.http.post<RubricAssistJob<GoldenCasesBundle>>(
      this.casesPath(courseId, rubricVersionId, 'proposals'),
      input,
      idempotent(idempotencyKey, QUIET_WIRE),
    );
  }

  casesProposal(
    courseId: string,
    rubricVersionId: string,
    id: string,
  ): Observable<RubricAssistJob<GoldenCasesBundle>> {
    return this.http.get<RubricAssistJob<GoldenCasesBundle>>(
      this.casesPath(courseId, rubricVersionId, `proposals/${encodeURIComponent(id)}`),
      QUIET_WIRE,
    );
  }

  /**
=======
    const version = encodeURIComponent(rubricVersionId);
    // The admin's institutional template has the same routes under /admin/rubric-templates.
    return courseId === PLATFORM_SCOPE
      ? `/llm/admin/rubric-templates/${version}/golden-set-authoring/${rest}`
      : `${coursePath(courseId)}/rubric-packs/${version}/golden-set-authoring/${rest}`;
  }

  /**
   * New test cases with AI for a published rubric (or, for `PLATFORM_SCOPE`, an institutional
   * template): the prompt already loaded with the rubric.
   */
  previewCasesPrompt(
    courseId: string,
    rubricVersionId: string,
    caseCount: number,
  ): Observable<RubricPromptPreview> {
    return this.http.post<RubricPromptPreview>(
      this.casesPath(courseId, rubricVersionId, 'prompt-previews'),
      { case_count: caseCount },
      QUIET_WIRE,
    );
  }

  casesExternalTemplate(
    courseId: string,
    rubricVersionId: string,
    userPrompt: string,
    caseCount: number,
  ): Observable<GoldenCasesExternalTemplate> {
    return this.http.post<GoldenCasesExternalTemplate>(
      this.casesPath(courseId, rubricVersionId, 'external-templates'),
      { user_prompt: userPrompt, case_count: caseCount },
      QUIET_WIRE,
    );
  }

  validateCasesExternal(
    courseId: string,
    rubricVersionId: string,
    pastedText: string,
  ): Observable<GoldenCasesExternalValidation> {
    return this.http.post<GoldenCasesExternalValidation>(
      this.casesPath(courseId, rubricVersionId, 'external-validations'),
      { pasted_text: pastedText },
      QUIET_WIRE,
    );
  }

  requestCasesProposal(
    courseId: string,
    rubricVersionId: string,
    input: GoldenCasesProposalInput,
    idempotencyKey: string,
  ): Observable<RubricAssistJob<GoldenCasesBundle>> {
    return this.http.post<RubricAssistJob<GoldenCasesBundle>>(
      this.casesPath(courseId, rubricVersionId, 'proposals'),
      input,
      idempotent(idempotencyKey, QUIET_WIRE),
    );
  }

  casesProposal(
    courseId: string,
    rubricVersionId: string,
    id: string,
  ): Observable<RubricAssistJob<GoldenCasesBundle>> {
    return this.http.get<RubricAssistJob<GoldenCasesBundle>>(
      this.casesPath(courseId, rubricVersionId, `proposals/${encodeURIComponent(id)}`),
      QUIET_WIRE,
    );
  }

  /**
>>>>>>> origin/develop
   * New test cases for a published rubric (by hand or with AI): they are published prepared for it
   * and its calibration starts (`POST rubric-packs/{versionId}/golden-set-confirmations`).
   */
  confirmCases(
    courseId: string,
    rubricVersionId: string,
    input: GoldenSetConfirmationInput,
    idempotencyKey: string,
  ): Observable<GoldenSetConfirmation> {
    return this.http.post<GoldenSetConfirmation>(
      courseId === PLATFORM_SCOPE
        ? `/llm/admin/rubric-templates/${encodeURIComponent(rubricVersionId)}/golden-set-confirmations`
        : `${coursePath(courseId)}/rubric-packs/${encodeURIComponent(rubricVersionId)}/golden-set-confirmations`,
      input,
      idempotent(idempotencyKey, QUIET_WIRE),
    );
  }
}

/**
 * @param failure an HTTP failure of these endpoints
 * @returns its stable authoring code, or null when the backend sent none
 */
export function authoringErrorCode(failure: unknown): AuthoringErrorCode | null {
  const code = failureAnswer(failure)?.body?.['code'];
  return typeof code === 'string' && (AUTHORING_ERROR_CODES as readonly string[]).includes(code)
    ? (code as AuthoringErrorCode)
    : null;
}

/**
 * @param failure a 422 of the confirmation
 * @returns the bundle errors it carries, by path (`errors[]` of the problem)
 */
export function bundleErrorsOf(failure: unknown): RubricBundleError[] {
  const errors = failureAnswer(failure)?.body?.['errors'];
  if (!Array.isArray(errors)) return [];
  return errors.filter(
    (item): item is RubricBundleError =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as RubricBundleError).path === 'string' &&
      typeof (item as RubricBundleError).code === 'string',
  );
}

/**
 * @param failure a 429 `EVALUATION_AUTHORING_BLOCKED`
 * @param now current time in milliseconds
 * @returns when the teacher may try again, in milliseconds since the epoch, or null
 */
export function blockedUntilOf(failure: unknown, now: number): number | null {
  const body = failureAnswer(failure)?.body;
  const until = body?.['blocked_until'];
  if (typeof until === 'string' && !Number.isNaN(Date.parse(until))) return Date.parse(until);
  const after = body?.['retry_after'];
  return typeof after === 'number' && after > 0 ? now + after * 1000 : null;
}
