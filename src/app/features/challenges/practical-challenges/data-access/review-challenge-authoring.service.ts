import { HttpContext } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { ResourceRef } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Observable, catchError, throwError } from 'rxjs';

import { HttpGenericService, errorBody } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { httpStatusOf } from '../../../../core/models/problem-details.model';

import {
  VpcrReviewChallengeAuthoringResponse,
  VpcrReviewChallengePreviewResponse,
  VpcrReviewChallengeRequest,
} from './review-challenge.models';

const VPCR_API_PATH = '/practical-challenge';

/** HTTP errors for VPCR authoring are shown inline, not as toasts. */
const inlineErrors = (): HttpContext => new HttpContext().set(SKIP_ERROR_TOAST, true);

/**
 * Service for VPCR authoring operations.
 * Handles creating, reading, previewing, and publishing VPCR content.
 */
@Injectable({ providedIn: 'root' })
export class ReviewChallengeAuthoringService {
  private readonly http = inject(HttpGenericService);

  private readonly challengeId = signal<string>('');
  private readonly version = signal<number | undefined>(undefined);

  /**
   * Gets the current VPCR authoring content for a challenge.
   * Returns undefined if not found or not VPCR.
   */
  getAuthoring(
    challengeId: string,
    version?: number,
  ): ResourceRef<VpcrReviewChallengeAuthoringResponse | undefined> {
    this.challengeId.set(challengeId);
    this.version.set(version);

    return rxResource({
      stream: () => {
        const id = this.challengeId();
        if (!id) {
          return throwError(() => new Error('Challenge ID is required'));
        }

        const url = `${VPCR_API_PATH}/challenges/${id}/review-content`;
        const versionParam = this.version() !== undefined ? { version: this.version() } : undefined;

        return this.http.get<VpcrReviewChallengeAuthoringResponse>(url, {
          context: inlineErrors(),
          params: versionParam,
        });
      },
    });
  }

  /**
   * Saves a VPCR draft for a challenge.
   */
  saveDraft(
    challengeId: string,
    request: VpcrReviewChallengeRequest,
  ): Observable<VpcrReviewChallengeAuthoringResponse> {
    return this.http
      .put<VpcrReviewChallengeAuthoringResponse, VpcrReviewChallengeRequest>(
        `${VPCR_API_PATH}/challenges/${challengeId}/review-content`,
        request,
        { context: inlineErrors() },
      )
      .pipe(
        catchError(error => {
          const body = errorBody(error) as { type?: string; detail?: string } | null;
          return throwError(
            () =>
              new Error(
                body?.detail ??
                  `Failed to save VPCR draft: ${httpStatusOf(error) ?? 'Unknown error'}`,
              ),
          );
        }),
      );
  }

  /**
   * Generates a preview of VPCR content without persisting.
   */
  preview(
    challengeId: string,
    request: VpcrReviewChallengeRequest,
  ): Observable<VpcrReviewChallengePreviewResponse> {
    return this.http
      .post<VpcrReviewChallengePreviewResponse, VpcrReviewChallengeRequest>(
        `${VPCR_API_PATH}/challenges/${challengeId}/review-content/preview`,
        request,
        { context: inlineErrors() },
      )
      .pipe(
        catchError(error => {
          const body = errorBody(error) as { type?: string; detail?: string } | null;
          return throwError(
            () =>
              new Error(
                body?.detail ??
                  `Failed to generate VPCR preview: ${httpStatusOf(error) ?? 'Unknown error'}`,
              ),
          );
        }),
      );
  }

  /**
   * Marks the current VPCR draft as READY (published).
   */
  markReady(challengeId: string): Observable<VpcrReviewChallengeAuthoringResponse> {
    return this.http
      .post<VpcrReviewChallengeAuthoringResponse, null>(
        `${VPCR_API_PATH}/challenges/${challengeId}/review-content/ready`,
        null,
        { context: inlineErrors() },
      )
      .pipe(
        catchError(error => {
          const body = errorBody(error) as { type?: string; detail?: string } | null;
          return throwError(
            () =>
              new Error(
                body?.detail ??
                  `Failed to publish VPCR content: ${httpStatusOf(error) ?? 'Unknown error'}`,
              ),
          );
        }),
      );
  }
}
