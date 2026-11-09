import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { RubricPack, ShadowRun, ShadowRunRequest } from './catalogs.models';
import { Page } from './calibration.models';
import {
  CalibrationResource,
  coursePath,
  idempotent,
  QUIET_WIRE,
  safe,
} from './course-calibration-api';
import { EvaluatorSkill } from './evaluator-skills.models';

/**
 * Every screen of these catalogs explains its own failures, so none of their requests raises the
 * global error toast (it would show the same failure twice).
 */
const WIRE = QUIET_WIRE;

/** The evaluator skills the teacher can see, optionally only those with a tag. */
@Injectable({ providedIn: 'root' })
export class EvaluatorSkillCatalogService {
  private readonly http = inject(HttpGenericService);

  /** @param tag a tag to filter by, empty for every skill */
  catalogResource(tag: () => string): CalibrationResource<EvaluatorSkill[]> {
    return safe(
      this.http.resource<EvaluatorSkill[]>(() => {
        const value = tag().trim();
        return {
          url: '/llm/evaluator-skills',
          params: value ? { tag: value } : undefined,
          context: WIRE.context,
        };
      }),
    );
  }
}

/** Rubric packs of a course: free dimensions, published together with a Golden Set. */
@Injectable({ providedIn: 'root' })
export class CourseRubricPacksService {
  private readonly http = inject(HttpGenericService);

  private path(courseId: string, versionId?: string): string {
    const base = `${coursePath(courseId)}/rubric-packs`;
    return versionId ? `${base}/${encodeURIComponent(versionId)}` : base;
  }

  packsResource(courseId: () => string | undefined): CalibrationResource<Page<RubricPack>> {
    return safe(
      this.http.resource<Page<RubricPack>>(() => {
        const id = courseId();
        return id ? { url: this.path(id), context: WIRE.context } : undefined;
      }),
    );
  }

  packResource(
    ids: () => { courseId: string; versionId: string } | undefined,
  ): CalibrationResource<RubricPack> {
    return safe(
      this.http.resource<RubricPack>(() => {
        const value = ids();
        return value
          ? { url: this.path(value.courseId, value.versionId), context: WIRE.context }
          : undefined;
      }),
    );
  }

  /**
   * Retires a published pack and the test cases prepared for it (logical delete, OpenAPI 4.56):
   * they leave every list. 409 `LLM_RESOURCE_IN_USE` while it calibrates, is the course's active
   * calibration or is assigned to a challenge.
   */
  retire(courseId: string, versionId: string): Observable<void> {
    return this.http.delete<void>(this.path(courseId, versionId), WIRE);
  }
}

/** Shadow runs: a candidate rubric grades the same cases as the active one, nothing changes. */
@Injectable({ providedIn: 'root' })
export class CourseShadowRunsService {
  private readonly http = inject(HttpGenericService);

  private path(courseId: string, runId?: string): string {
    const base = `${coursePath(courseId)}/shadow-runs`;
    return runId ? `${base}/${encodeURIComponent(runId)}` : base;
  }

  /** Newest first, at most 100. */
  runsResource(courseId: () => string | undefined): CalibrationResource<Page<ShadowRun>> {
    return safe(
      this.http.resource<Page<ShadowRun>>(() => {
        const id = courseId();
        return id ? { url: this.path(id), context: WIRE.context } : undefined;
      }),
    );
  }

  runResource(
    ids: () => { courseId: string; runId: string } | undefined,
  ): CalibrationResource<ShadowRun> {
    return safe(
      this.http.resource<ShadowRun>(() => {
        const value = ids();
        return value
          ? { url: this.path(value.courseId, value.runId), context: WIRE.context }
          : undefined;
      }),
    );
  }

  /**
   * Queues a run (202). The same Idempotency-Key answers the run it already created; a course
   * without an active calibration answers 409.
   */
  start(
    courseId: string,
    request: ShadowRunRequest,
    idempotencyKey?: string,
  ): Observable<ShadowRun> {
    return this.http.post<ShadowRun>(
      this.path(courseId),
      request,
      idempotent(idempotencyKey, WIRE),
    );
  }
}
