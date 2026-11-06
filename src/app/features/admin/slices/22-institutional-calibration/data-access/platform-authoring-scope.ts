import { computed, inject, Provider, signal } from '@angular/core';
import { catchError, finalize, map, Observable, of, shareReplay, switchMap, tap } from 'rxjs';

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
  /**
   * The target as this screen last set it. It stands for the server's one only while that is being
   * read again; once read, the server's target rules (another admin may have changed it).
   */
  let selected: string | null = null;
  /** The revert on its way: a new choice waits for it, so both selections arrive in order. */
  let undoing: Observable<null> | null = null;
  /** The last `apply` changed the server's target. */
  let changed = false;
  return {
    options: computed(() => list().map(item => ({ id: item.id, label: candidateLabel(item) }))),
    defaultId,
    loading: computed(() => candidates.isLoading() || target.isLoading()),
    failed: computed(() => !!candidates.error() || !!target.error()),
    reload: () => {
      selected = null;
      candidates.reload();
      target.reload();
    },
    apply: modelId =>
      (undoing ?? of(null)).pipe(
        switchMap(() => {
          // What this screen set counts only while the server's target is being read again.
          const before = selected !== null && target.isLoading() ? selected : targetId();
          // Already the target: a change still waiting for its confirmation is kept to undo.
          if (modelId === before) return of({});
          return runs.selectForCalibration(modelId).pipe(
            tap(() => {
              // A second change keeps the target from before the first one.
              if (!changed) previous = before || null;
              changed = true;
              selected = modelId;
              target.reload();
            }),
            map(() => ({})),
          );
        }),
      ),
    commit: () => {
      previous = null;
      changed = false;
    },
    undo: () => {
      if (!changed) return 'none';
      changed = false;
      const back = previous;
      previous = null;
      // There was no target before: none can be put back, so the chosen one stays.
      if (!back) return 'kept';
      // error-toast-exempt: best effort; the target shown is read again either way.
      const revert = runs.selectForCalibration(back).pipe(
        map(() => {
          selected = back;
          return null;
        }),
        catchError(() => {
          selected = null;
          return of(null);
        }),
        finalize(() => {
          undoing = null;
          target.reload();
        }),
        shareReplay(1),
      );
      undoing = revert;
      revert.subscribe();
      return 'reverted';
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
