import { HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import {
  ClonedRubric,
  DerivedGoldenSet,
  PresetDetail,
  PresetPage,
  RubricPack,
  RubricPackInput,
  ShadowRun,
  ShadowRunRequest,
} from './catalogs.models';
import { Page } from './calibration.models';
import { CalibrationResource, coursePath, QUIET_WIRE, safe } from './course-calibration-api';
import { EvaluatorSkill } from './evaluator-skills.models';

/**
 * Every screen of these catalogs explains its own failures, so none of their requests raises the
 * global error toast (it would show the same failure twice).
 */
const WIRE = QUIET_WIRE;

/** The Idempotency-Key a write requires: fresh unless a retry passes its own. */
const idempotent = (
  key: string = crypto.randomUUID(),
): { headers: HttpHeaders; context: typeof WIRE.context } => ({
  ...WIRE,
  headers: new HttpHeaders({ 'Idempotency-Key': key }),
});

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

/** Shared evaluation presets: a rubric and a Golden Set a course can start from. */
@Injectable({ providedIn: 'root' })
export class EvaluationPresetsService {
  private readonly http = inject(HttpGenericService);

  /** With `course_id` the list also has the presets shared only with that course. */
  presetsResource(
    query: () => { courseId: string; q: string; page: number; size: number } | undefined,
  ): CalibrationResource<PresetPage> {
    return safe(
      this.http.resource<PresetPage>(() => {
        const value = query();
        if (!value) {
          return undefined;
        }
        const q = value.q.trim();
        return {
          url: '/llm/evaluation-presets',
          params: {
            course_id: value.courseId,
            page: value.page,
            size: value.size,
            ...(q ? { q } : {}),
          },
          context: WIRE.context,
        };
      }),
    );
  }

  detailResource(
    ids: () => { courseId: string; presetId: string } | undefined,
  ): CalibrationResource<PresetDetail> {
    return safe(
      this.http.resource<PresetDetail>(() => {
        const value = ids();
        return value
          ? {
              url: `/llm/evaluation-presets/${encodeURIComponent(value.presetId)}`,
              params: { course_id: value.courseId },
              context: WIRE.context,
            }
          : undefined;
      }),
    );
  }

  /** Copies the preset's rubric into the course as a new draft. */
  cloneToCourse(
    presetId: string,
    courseId: string,
    idempotencyKey?: string,
  ): Observable<ClonedRubric> {
    return this.http.post<ClonedRubric>(
      `/llm/evaluation-presets/${encodeURIComponent(presetId)}/clone-to-course/${encodeURIComponent(courseId)}`,
      null,
      idempotent(idempotencyKey),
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

  create(courseId: string, input: RubricPackInput): Observable<RubricPack> {
    return this.http.post<RubricPack>(this.path(courseId), input, WIRE);
  }

  /** `revision` is the optimistic lock: a 409 means another device saved first. */
  save(
    courseId: string,
    versionId: string,
    revision: number,
    input: RubricPackInput,
  ): Observable<RubricPack> {
    return this.http.patch<RubricPack>(this.path(courseId, versionId), input, {
      ...WIRE,
      headers: new HttpHeaders({ 'If-Match': String(revision) }),
    });
  }

  /** Publishes the pack with a published Golden Set of the course. */
  publish(courseId: string, versionId: string, goldenSetVersionId: string): Observable<RubricPack> {
    return this.http.post<RubricPack>(
      `${this.path(courseId, versionId)}/publish`,
      { golden_set_version_id: goldenSetVersionId },
      WIRE,
    );
  }

  /** Makes a Golden Set draft prepared for the pack's dimensions from a published one. */
  deriveGoldenSet(
    courseId: string,
    versionId: string,
    goldenSetVersionId: string,
  ): Observable<DerivedGoldenSet> {
    return this.http.post<DerivedGoldenSet>(
      `${this.path(courseId, versionId)}/derive-golden-set`,
      { golden_set_version_id: goldenSetVersionId },
      WIRE,
    );
  }

  nextVersion(courseId: string, versionId: string): Observable<RubricPack> {
    return this.http.post<RubricPack>(`${this.path(courseId, versionId)}/next-version`, {}, WIRE);
  }

  remove(courseId: string, versionId: string): Observable<void> {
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
    return this.http.post<ShadowRun>(this.path(courseId), request, idempotent(idempotencyKey));
  }
}
