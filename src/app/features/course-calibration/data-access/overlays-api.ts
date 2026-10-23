import { HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import {
  CalibrationResource,
  coursePath,
  idempotent,
  QUIET_WIRE,
  safe,
} from './course-calibration-api';
import {
  EffectiveProfile,
  OverlayDraftRequest,
  OverlayInput,
  RubricOverlay,
  RubricOverlayPage,
} from './overlays.models';

/** Ids that address one overlay version of a challenge. */
export interface OverlayAddress {
  courseId: string;
  challengeId: string;
  versionId: string;
}

/**
 * Per-challenge rubric overlays. Every screen of this catalog explains its own failures, so no
 * request raises the global error toast.
 */
@Injectable({ providedIn: 'root' })
export class ChallengeRubricOverlaysService {
  private readonly http = inject(HttpGenericService);

  private path(courseId: string, challengeId: string, versionId?: string): string {
    const base = `${coursePath(courseId)}/challenges/${encodeURIComponent(challengeId)}/rubric-overlay`;
    return versionId ? `${base}/${encodeURIComponent(versionId)}` : base;
  }

  /** The versions of the overlays of one challenge. */
  versionsResource(
    ids: () => { courseId: string; challengeId: string } | undefined,
  ): CalibrationResource<RubricOverlayPage> {
    return safe(
      this.http.resource<RubricOverlayPage>(() => {
        const value = ids();
        return value
          ? { url: this.path(value.courseId, value.challengeId), context: QUIET_WIRE.context }
          : undefined;
      }),
    );
  }

  /** One overlay version. */
  overlayResource(ids: () => OverlayAddress | undefined): CalibrationResource<RubricOverlay> {
    return safe(
      this.http.resource<RubricOverlay>(() => {
        const value = ids();
        return value
          ? {
              url: this.path(value.courseId, value.challengeId, value.versionId),
              context: QUIET_WIRE.context,
            }
          : undefined;
      }),
    );
  }

  /** The profile an evaluation of the challenge applies with this overlay. */
  effectiveResource(ids: () => OverlayAddress | undefined): CalibrationResource<EffectiveProfile> {
    return safe(
      this.http.resource<EffectiveProfile>(() => {
        const value = ids();
        return value
          ? {
              url: `${this.path(value.courseId, value.challengeId, value.versionId)}/effective`,
              context: QUIET_WIRE.context,
            }
          : undefined;
      }),
    );
  }

  /** Creates a draft anchored to a published rubric of the course. */
  createDraft(
    courseId: string,
    challengeId: string,
    request: OverlayDraftRequest,
    idempotencyKey?: string,
  ): Observable<RubricOverlay> {
    return this.http.post<RubricOverlay>(
      this.path(courseId, challengeId),
      request,
      idempotent(idempotencyKey, QUIET_WIRE),
    );
  }

  /** Saves the draft; `revision` is the optimistic lock (409 when another device saved first). */
  save(address: OverlayAddress, revision: number, input: OverlayInput): Observable<RubricOverlay> {
    return this.http.patch<RubricOverlay>(
      this.path(address.courseId, address.challengeId, address.versionId),
      input,
      { ...QUIET_WIRE, headers: new HttpHeaders({ 'If-Match': String(revision) }) },
    );
  }

  publish(address: OverlayAddress, idempotencyKey?: string): Observable<void> {
    return this.http.post<void>(
      `${this.path(address.courseId, address.challengeId, address.versionId)}/publish`,
      null,
      idempotent(idempotencyKey, QUIET_WIRE),
    );
  }

  nextVersion(address: OverlayAddress, idempotencyKey?: string): Observable<RubricOverlay> {
    return this.http.post<RubricOverlay>(
      `${this.path(address.courseId, address.challengeId, address.versionId)}/next-version`,
      null,
      idempotent(idempotencyKey, QUIET_WIRE),
    );
  }
}
