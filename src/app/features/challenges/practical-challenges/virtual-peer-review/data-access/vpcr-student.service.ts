import { HttpContext } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { ResourceRef } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Observable, catchError, throwError } from 'rxjs';

import { HttpGenericService, errorBody } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { httpStatusOf } from '../../../../../core/models/problem-details.model';

import {
  VpcrReviewContentStudentResponse,
  VpcrReviewSubmissionRequest,
  VpcrReviewSubmissionResponse,
} from './vpcr.models';

const VPCR_API_PATH = '/practical-challenge';

/** HTTP errors for VPCR student operations are shown inline, not as toasts. */
const inlineErrors = (): HttpContext => new HttpContext().set(SKIP_ERROR_TOAST, true);

/**
 * Service for VPCR student operations.
 * Handles reading pinned content and submitting reviews.
 */
@Injectable({ providedIn: 'root' })
export class VpcrStudentService {
  private readonly http = inject(HttpGenericService);

  private readonly attemptId = signal<string>('');

  /**
   * Gets the VPCR content pinned to a student's attempt.
   * Returns undefined if not found, not VPCR, or not accessible.
   */
  getReviewChallenge(attemptId: string): ResourceRef<VpcrReviewContentStudentResponse | undefined> {
    this.attemptId.set(attemptId);

    return rxResource({
      stream: () => {
        const id = this.attemptId();
        if (!id) {
          return throwError(() => new Error('Attempt ID is required'));
        }

        return this.http
          .get<VpcrReviewContentStudentResponse>(
            `${VPCR_API_PATH}/attempts/${id}/review-challenge`,
            { context: inlineErrors() },
          )
          .pipe(
            catchError(error => {
              const status = httpStatusOf(error);
              // 404 means no content pinned or not VPCR - return undefined
              if (status === 404) {
                return throwError(() => new Error('VPCR content not found for this attempt'));
              }
              const body = errorBody(error) as { type?: string; detail?: string } | null;
              return throwError(
                () =>
                  new Error(
                    body?.detail ??
                      `Failed to load VPCR content: ${status ?? 'Unknown error'}`,
                  ),
              );
            }),
          );
      },
    });
  }

  /**
   * Gets the student's own submission for a VPCR attempt.
   * Returns undefined if not found or not submitted yet.
   */
  getSubmission(attemptId: string): ResourceRef<VpcrReviewSubmissionResponse | undefined> {
    this.attemptId.set(attemptId);

    return rxResource({
      stream: () => {
        const id = this.attemptId();
        if (!id) {
          return throwError(() => new Error('Attempt ID is required'));
        }

        return this.http
          .get<VpcrReviewSubmissionResponse>(
            `${VPCR_API_PATH}/attempts/${id}/review-submission`,
            { context: inlineErrors() },
          )
          .pipe(
            catchError(error => {
              const status = httpStatusOf(error);
              // 404 means no submission yet - return undefined
              if (status === 404) {
                return throwError(() => new Error('No submission found for this attempt'));
              }
              const body = errorBody(error) as { type?: string; detail?: string } | null;
              return throwError(
                () =>
                  new Error(
                    body?.detail ??
                      `Failed to load VPCR submission: ${status ?? 'Unknown error'}`,
                  ),
              );
            }),
          );
      },
    });
  }

  /**
   * Submits a student's review for a VPCR attempt.
   * This is a one-shot operation - only one submission is allowed per attempt.
   */
  submitReview(
    attemptId: string,
    request: VpcrReviewSubmissionRequest,
    idempotencyKey?: string,
  ): Observable<VpcrReviewSubmissionResponse> {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined;

    return this.http
      .post<VpcrReviewSubmissionResponse, VpcrReviewSubmissionRequest>(
        `${VPCR_API_PATH}/attempts/${attemptId}/review-submission`,
        request,
        {
          context: inlineErrors(),
          headers,
        },
      )
      .pipe(
        catchError(error => {
          const body = errorBody(error) as { type?: string; detail?: string } | null;
          const status = httpStatusOf(error);
          
          // Map common error codes to more descriptive messages
          let message = body?.detail ?? 'Failed to submit VPCR review';
          
          if (status === 409) {
            message = 'A different review was already submitted for this attempt';
          } else if (status === 400) {
            message = body?.detail ?? 'Invalid review submission data';
          }
          
          return throwError(() => new Error(message));
        }),
      );
  }
}
