import { HttpContext, HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { Observable, catchError, throwError } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { PRACTICAL_CHALLENGE_API_PATH } from '../../practical-challenges/data-access/practical-challenges.service';

import {
  CodeComment,
  CodeCommentEdit,
  CodeCommentInput,
  CodeReview,
  CodeReviewList,
  GradeAdjustment,
  GradeAdjustments,
  GradeChange,
  Regrade,
  RegradeList,
  ReviewAction,
  ReviewError,
  ReviewFailureKind,
  StudentCodeReviews,
} from './code-review.models';

const encode = (value: string): string => encodeURIComponent(value);

/** Review errors are shown inline (callouts, field messages), so the global toast stays off. */
const inlineErrors = (): HttpContext => new HttpContext().set(SKIP_ERROR_TOAST, true);

/** The failure kind of an HTTP status; anything unexpected is a generic failure. */
function kindOf(status: number | undefined): ReviewFailureKind {
  switch (status) {
    case 400:
    case 422:
      return 'validation';
    case 403:
      return 'forbidden';
    case 404:
      return 'notFound';
    case 409:
      return 'conflict';
    case 503:
      return 'serviceDown';
    default:
      return 'failed';
  }
}

/** The 409 the back answers for an attempt the teacher grades in the Motor (grading mode MANUAL or MIXED). */
function isManualGradingProblem(type: unknown): boolean {
  return typeof type === 'string' && type.endsWith('/grade-adjustment-manual-grading');
}

/** Maps a failed review request to the error the screen explains (fields from `errors[].field`). */
export function toReviewError(action: ReviewAction, error: unknown): ReviewError {
  const failure = error instanceof HttpErrorResponse ? error : null;
  const body = failure?.error as
    { type?: unknown; errors?: { field?: unknown }[] } | null | undefined;
  const baseKind = kindOf(failure?.status);
  const kind =
    action === 'adjust' && baseKind === 'conflict' && isManualGradingProblem(body?.type)
      ? 'manualGrading'
      : baseKind;
  const fields = (body?.errors ?? [])
    .map(item => item.field)
    .filter((field): field is string => typeof field === 'string');
  return { action, kind, fields: kind === 'validation' ? fields : [] };
}

/**
 * Code review of a practical attempt, as the teacher writes it: the draft comments on the
 * submitted lines and their publication. Wire names are snake_case; the shared case converter
 * maps them to the camelCase used here, so no field is renamed by hand.
 *
 * Nothing is cached: the draft changes with every mutation. The screen reloads the resource
 * from `review()` after each successful call.
 */
@Injectable({ providedIn: 'root' })
export class CodeReviewService {
  private readonly http = inject(HttpGenericService);

  /** Published rounds and the caller's draft of the attempt. `undefined` while there is no id. */
  review(attemptId: () => string | undefined): HttpResourceRef<CodeReviewList | undefined> {
    return this.http.resource<CodeReviewList>(() => {
      const id = attemptId();
      return id ? this.base(id) : undefined;
    });
  }

  /**
   * Published rounds of the student's own attempt (read only). The failure is not toasted: the
   * code stays readable without the comments, and a foreign attempt answers 404 on purpose.
   */
  studentReview(attemptId: () => string | undefined): ResourceRef<StudentCodeReviews | undefined> {
    return rxResource({
      params: attemptId,
      stream: ({ params }) =>
        this.http.get<StudentCodeReviews>(
          `${PRACTICAL_CHALLENGE_API_PATH}/attempts/${encode(params)}/code-reviews`,
          { context: inlineErrors() },
        ),
    });
  }

  /**
   * Re-corrections of the attempt, newest first (teacher only). Not toasted: with the feature off
   * the routes answer 404, and the screen simply offers no result.
   */
  regrades(attemptId: () => string | undefined): ResourceRef<RegradeList | undefined> {
    return rxResource({
      params: attemptId,
      stream: ({ params }) =>
        this.http.get<RegradeList>(this.regradesBase(params), { context: inlineErrors() }),
    });
  }

  /** Re-grades the attempt with the suggestions of a published round; `PENDING` when it is async. */
  requestRegrade(attemptId: string, codeReviewId: string): Observable<Regrade> {
    return this.http
      .post<Regrade, { codeReviewId: string }>(
        this.regradesBase(attemptId),
        { codeReviewId },
        { context: inlineErrors() },
      )
      .pipe(catchError(error => throwError(() => toReviewError('regrade', error))));
  }

  /**
   * Confirmed grade revisions of the attempt (teacher only). Not toasted: the screen explains a
   * failed read itself.
   */
  gradeAdjustments(attemptId: () => string | undefined): ResourceRef<GradeAdjustments | undefined> {
    return rxResource({
      params: attemptId,
      stream: ({ params }) =>
        this.http.get<GradeAdjustments>(this.adjustmentsBase(params), {
          context: inlineErrors(),
        }),
    });
  }

  /**
   * Confirms a grade for the attempt. It is NOT idempotent: every call appends a revision, so the
   * caller must never retry it on its own; after a failure it reads the revisions first.
   */
  adjustGrade(
    attemptId: string,
    change: GradeChange & { readonly codeReviewId: string | null },
  ): Observable<GradeAdjustment> {
    return this.http
      .post<GradeAdjustment, GradeChange & { codeReviewId: string | null }>(
        this.adjustmentsBase(attemptId),
        change,
        { context: inlineErrors() },
      )
      .pipe(catchError(error => throwError(() => toReviewError('adjust', error))));
  }

  /** Adds a comment to the caller's draft; the first comment creates the draft. */
  addComment(attemptId: string, input: CodeCommentInput): Observable<CodeComment> {
    return this.http
      .post<CodeComment, CodeCommentInput>(`${this.base(attemptId)}/draft/comments`, input, {
        context: inlineErrors(),
      })
      .pipe(catchError(error => throwError(() => toReviewError('save', error))));
  }

  /** Changes the range, body or suggestion of a draft comment. */
  editComment(
    attemptId: string,
    commentId: string,
    edit: CodeCommentEdit,
  ): Observable<CodeComment> {
    return this.http
      .patch<CodeComment, CodeCommentEdit>(
        `${this.base(attemptId)}/draft/comments/${encode(commentId)}`,
        edit,
        { context: inlineErrors() },
      )
      .pipe(catchError(error => throwError(() => toReviewError('save', error))));
  }

  /** Removes a draft comment. */
  deleteComment(attemptId: string, commentId: string): Observable<void> {
    return this.http
      .delete<void>(`${this.base(attemptId)}/draft/comments/${encode(commentId)}`, {
        context: inlineErrors(),
      })
      .pipe(catchError(error => throwError(() => toReviewError('delete', error))));
  }

  /** Publishes the draft as a round; the backend refuses a draft without comments (409). */
  publish(attemptId: string, summary: string | null): Observable<CodeReview> {
    return this.http
      .post<CodeReview, { summary: string | null }>(
        `${this.base(attemptId)}/draft/publish`,
        { summary },
        { context: inlineErrors() },
      )
      .pipe(catchError(error => throwError(() => toReviewError('publish', error))));
  }

  private adjustmentsBase(attemptId: string): string {
    return `${PRACTICAL_CHALLENGE_API_PATH}/assessment/attempts/${encode(attemptId)}/grade-adjustments`;
  }

  private regradesBase(attemptId: string): string {
    return `${PRACTICAL_CHALLENGE_API_PATH}/assessment/attempts/${encode(attemptId)}/regrades`;
  }

  private base(attemptId: string): string {
    return `${PRACTICAL_CHALLENGE_API_PATH}/assessment/attempts/${encode(attemptId)}/code-reviews`;
  }
}
