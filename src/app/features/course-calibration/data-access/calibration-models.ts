import { inject, Injectable, Signal } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService, SafeResource, safeResource } from '../../../core/http';
import { failureAnswer } from './calibration.models';
import { coursePath, QUIET_WIRE } from './course-calibration-api';

/** One model the calibration can be launched with, as the picker shows it. */
export interface CalibrationModelOption {
  id: string;
  /** "provider · model". */
  label: string;
}

/** `GET /courses/{courseId}/calibration-models`: the candidates and the one used by default. */
export interface CourseCalibrationModels {
  default_deployment_id: string | null;
  items: {
    id: string;
    provider_key?: string | null;
    credential_name?: string | null;
    model_id?: string | null;
    candidate_slot?: number | null;
  }[];
}

/**
 * Which model launches the calibration of a scope, and how the choice reaches the server: the
 * course sends it as `deployment_id` in the confirmation; the platform selects it first.
 */
export interface CalibrationModelChoice {
  readonly options: Signal<readonly CalibrationModelOption[]>;
  /** The model used when the choice is not changed; '' when there is none to assume. */
  readonly defaultId: Signal<string>;
  readonly loading: Signal<boolean>;
  readonly failed: Signal<boolean>;
  reload(): void;
  /**
   * Applies the choice before the calibration is confirmed.
   *
   * @param id the chosen model
   * @returns the part of the confirmation body that carries the choice (empty when already set)
   */
  apply(id: string): Observable<{ deployment_id?: string }>;
  /**
   * Undoes what `apply` changed on the server when the confirmation was refused (nothing was
   * created).
   *
   * @returns `none` when `apply` changed nothing, `reverted` when the previous model is put back,
   *   `kept` when there was none to put back and the chosen model stays selected
   */
  undo(): ModelUndo;
  /** The confirmation was saved: what `apply` changed stays, there is nothing left to undo. */
  commit(): void;
}

/** What {@link CalibrationModelChoice.undo} could do with the model `apply` selected. */
export type ModelUndo = 'none' | 'reverted' | 'kept';

/**
 * @param candidate a model of the picker
 * @returns "Anthropic · claude-sonnet-5-5", or the id when it has neither
 */
export function modelOptionLabel(candidate: {
  id: string;
  provider_key?: string | null;
  credential_name?: string | null;
  model_id?: string | null;
}): string {
  const name = [candidate.provider_key, candidate.credential_name].find(value => !!value);
  return [name, candidate.model_id].filter(part => !!part).join(' · ') || candidate.id;
}

/**
 * @param labelled models with their label
 * @returns the options; two models that read the same get their credential to tell them apart
 */
export function modelOptionsOf(
  labelled: readonly { id: string; label: string; credential?: string | null }[],
): CalibrationModelOption[] {
  return labelled.map(item => {
    const repeated = labelled.filter(other => other.label === item.label).length > 1;
    return {
      id: item.id,
      label: repeated && item.credential ? `${item.label} (${item.credential})` : item.label,
    };
  });
}

/** Read of the models a course can calibrate with (`/llm/courses/{courseId}/calibration-models`). */
@Injectable({ providedIn: 'root' })
export class CalibrationModelsService {
  private readonly http = inject(HttpGenericService);

  /** Quiet: the picker says a failed read itself. */
  modelsResource(courseId: () => string | undefined): SafeResource<CourseCalibrationModels> {
    return safeResource(
      this.http.resource<CourseCalibrationModels>(() => {
        const id = courseId();
        return id
          ? { url: `${coursePath(id)}/calibration-models`, context: QUIET_WIRE.context }
          : undefined;
      }),
    );
  }
}

/** Codes of a confirmation refused because there is no model, or the one chosen cannot run. */
const MODEL_UNAVAILABLE_CODES = [
  'CALIBRATION_MODEL_NOT_SELECTED',
  'CALIBRATED_PROVIDER_UNAVAILABLE',
];

/**
 * @param failure a failed confirmation
 * @returns the i18n key that explains a model problem, or null when the failure is not about it
 */
export function modelFailureKey(failure: unknown): string | null {
  const answer = failureAnswer(failure);
  if (!answer) return null;
  const code = answer.body?.['code'];
  if (typeof code === 'string' && MODEL_UNAVAILABLE_CODES.includes(code)) {
    return 'calibrationFlow.model.errors.unavailable';
  }
  const errors = answer.body?.['errors'];
  const onModel =
    answer.status === 422 &&
    Array.isArray(errors) &&
    errors.some(error => (error as { path?: unknown } | null)?.path === 'deployment_id');
  return onModel ? 'calibrationFlow.model.errors.invalid' : null;
}
