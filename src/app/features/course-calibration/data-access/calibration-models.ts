import { inject, Injectable, Signal } from '@angular/core';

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
 * course and the platform send it as `deployment_id` in the confirmation.
 */
export interface CalibrationModelChoice {
  readonly options: Signal<readonly CalibrationModelOption[]>;
  /** The model used when the choice is not changed; '' when there is none to assume. */
  readonly defaultId: Signal<string>;
  readonly loading: Signal<boolean>;
  readonly failed: Signal<boolean>;
  reload(): void;
}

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
  // llm-service names the field in `field` (VALIDATION_ERROR); older answers used `path`.
  const errors = answer.body?.['errors'];
  const onModel =
    answer.status === 422 &&
    Array.isArray(errors) &&
    errors.some(error => {
      const item = error as { field?: unknown; path?: unknown } | null;
      return item?.field === 'deployment_id' || item?.path === 'deployment_id';
    });
  return onModel ? 'calibrationFlow.model.errors.invalid' : null;
}

/**
 * The model a picker starts on: there is never an empty choice while there are models.
 *
 * @param options the models of the picker
 * @param preferred the ids to start on, in order (e.g. the course default, the target)
 * @returns the first preferred id that is listed, else the first model, else ''
 */
export function startingModelId(
  options: readonly { id: string }[],
  ...preferred: (string | null | undefined)[]
): string {
  const listed = preferred.find(id => !!id && options.some(item => item.id === id));
  return listed ?? options[0]?.id ?? '';
}

/** Why a relaunch cannot reuse the model of a run. */
export type RelaunchRefusal = 'ModelsPending' | 'ModelUnknown' | 'ModelGone';

/**
 * The model a relaunch uses: the one of the run, while it is still offered. Never another one in
 * its place.
 *
 * @param model the model the run used, when known
 * @param options the models offered now
 * @param failed the list of models could not be read
 * @returns the model to relaunch with, or the reason there is none
 */
export function relaunchModelOf(
  model: string | undefined | null,
  options: readonly { id: string }[],
  failed: boolean,
): { id: string } | { refusal: RelaunchRefusal } {
  if (failed || options.length === 0) return { refusal: 'ModelsPending' };
  if (!model) return { refusal: 'ModelUnknown' };
  if (!options.some(item => item.id === model)) return { refusal: 'ModelGone' };
  return { id: model };
}

/**
 * @param options the models of the picker
 * @param modelId the model chosen
 * @param failed the list of models could not be read
 * @returns whether a model of the list is chosen; never when the list could not be read
 */
export function isModelChosen(
  options: readonly { id: string }[],
  modelId: string,
  failed: boolean,
): boolean {
  return !failed && options.some(item => item.id === modelId);
}
