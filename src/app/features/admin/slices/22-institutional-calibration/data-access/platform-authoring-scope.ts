import { computed, inject, Provider, signal } from '@angular/core';
import { finalize, map, of, tap } from 'rxjs';

import {
  AUTHORING_SCOPE,
  AuthoringScope,
  PLATFORM_SCOPE,
} from '../../../../course-calibration/data-access/authoring-scope';
import { CalibrationModelChoice } from '../../../../course-calibration/data-access/calibration-models';
import {
  toEvaluatorCandidate,
  toEvaluatorCandidates,
} from '../../13-golden-set-runs/data-access/calibration-run.models';
import { CalibrationRunsService } from '../../13-golden-set-runs/data-access/calibration-runs.service';
import { RubricTemplatesService } from '../../21-rubric-templates/data-access/rubric-templates.service';
import { candidateLabel, INSTITUTIONAL_CALIBRATION_PATH } from './institutional-calibration-view';

/**
 * The models the admin can calibrate (the evaluator candidates). The platform has one calibration
 * target: choosing another one selects it first, then the calibration is confirmed; if the
 * confirmation is refused, `undo` selects the previous target again.
 *
 * @returns the platform's picker of models
 */
export function platformCalibrationModels(): CalibrationModelChoice {
  const runs = inject(CalibrationRunsService);
  const candidates = runs.candidatesResource();
  const target = runs.calibrationTargetResource();
  const list = computed(() =>
    toEvaluatorCandidates(candidates.hasValue() ? candidates.value() : null),
  );
  const targetId = computed(
    () => toEvaluatorCandidate(target.hasValue() ? target.value() : null)?.id ?? '',
  );
  // Only the current target is assumed: without it the admin has to choose one.
  const defaultId = computed(() => (list().some(item => item.id === targetId()) ? targetId() : ''));
  /** The target before the last change, to put it back when the confirmation is refused. */
  let previous: string | null = null;
  return {
    options: computed(() => list().map(item => ({ id: item.id, label: candidateLabel(item) }))),
    defaultId,
    loading: computed(() => candidates.isLoading() || target.isLoading()),
    failed: computed(() => !!candidates.error() || !!target.error()),
    reload: () => {
      candidates.reload();
      target.reload();
    },
    apply: modelId => {
      const before = targetId();
      if (modelId === before) {
        previous = null;
        return of({});
      }
      return runs.selectForCalibration(modelId).pipe(
        tap(() => {
          previous = before || null;
          target.reload();
        }),
        map(() => ({})),
      );
    },
    undo: () => {
      const back = previous;
      previous = null;
      if (!back) return;
      // error-toast-exempt: best effort; the target shown is read again either way.
      runs
        .selectForCalibration(back)
        .pipe(finalize(() => target.reload()))
        .subscribe({ error: () => undefined });
    },
  };
}

/**
 * The admin builds with the teacher's screens: the rubric is the institutional template and its
 * cases the institutional golden set (`/admin/rubric-authoring/*`, llm-service P8).
 *
 * @returns the platform scope, for the admin's routes
 */
export function platformAuthoringScope(): Provider {
  return {
    provide: AUTHORING_SCOPE,
    useFactory: (): AuthoringScope => ({
      id: signal(PLATFORM_SCOPE).asReadonly(),
      platform: true,
      rubrics: inject(RubricTemplatesService).templatesResource(),
      templates: null,
      hubLink: signal([INSTITUTIONAL_CALIBRATION_PATH]).asReadonly(),
      models: platformCalibrationModels(),
    }),
  };
}
