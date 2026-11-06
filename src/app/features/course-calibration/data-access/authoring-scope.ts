import { computed, inject, InjectionToken, Provider, Signal } from '@angular/core';
import { of } from 'rxjs';

import { SafeResource } from '../../../core/http/safe-resource';
import { CohortContextFacade } from '../../courses/data-access/cohort-context.facade';
import {
  CalibrationModelChoice,
  CalibrationModelsService,
  modelOptionLabel,
  modelOptionsOf,
} from './calibration-models';
import { RubricAnchors, VersionState } from './calibration.models';
import { CourseRubricPacksService } from './catalogs-api';
import { CourseRubricsService, QUIET_WIRE } from './course-calibration-api';

/** Scope id of the admin's authoring: llm-service answers it under `/admin/rubric-authoring`. */
export const PLATFORM_SCOPE = 'platform';

/** A published rubric as the flow reads it: a course rubric pack or an institutional template. */
export interface ScopeRubric {
  id: string;
  name: string;
  version: number;
  state: VersionState;
  dimensions?:
    | readonly {
        key: string;
        label: string | null;
        criterion: string | null;
        weight: number | null;
        anchors?: RubricAnchors | null;
      }[]
    | null;
}

/** The part of a resource the flow reads. */
export type ScopeResource<T> = Pick<SafeResource<T>, 'value' | 'error' | 'reload'>;

/**
 * Where a rubric is built: a course (the teacher) or the platform (the admin, whose rubric is the
 * institutional template every course is offered). The flow screens are the same; only the
 * endpoints, the rubrics they start from and the way back change.
 */
export interface AuthoringScope {
  /** The course id, or `PLATFORM_SCOPE`; undefined while the course loads. */
  readonly id: Signal<string | undefined>;
  readonly platform: boolean;
  /** The rubrics of the scope: every version, the flow keeps the published ones. */
  readonly rubrics: ScopeResource<{ items: ScopeRubric[] }>;
  /** Platform templates a new course rubric may start from; none for the platform itself. */
  readonly templates: ScopeResource<{ items: ScopeRubric[] }> | null;
  /** The calibration hub of the scope. */
  readonly hubLink: Signal<string[]>;
  /** The models the calibration can be launched with, and how the choice is applied. */
  readonly models: CalibrationModelChoice;
}

export const AUTHORING_SCOPE = new InjectionToken<AuthoringScope>('AUTHORING_SCOPE');

/** @returns the scope of the course on display, for the teacher's routes */
export function courseAuthoringScope(): Provider {
  return {
    provide: AUTHORING_SCOPE,
    useFactory: (): AuthoringScope => {
      const facade = inject(CohortContextFacade);
      const id = computed(() => facade.cohort()?.id);
      const models = inject(CalibrationModelsService).modelsResource(id);
      return {
        id,
        platform: false,
        rubrics: inject(CourseRubricPacksService).packsResource(id),
        // Quiet like the rubrics: the flow's catalog callout says a failed read (catalogError).
        templates: inject(CourseRubricsService).templatesResource(() => !!id(), QUIET_WIRE),
        hubLink: computed(() => ['/courses', id() ?? '', 'ai-consumption', 'calibration']),
        models: {
          options: computed(() =>
            modelOptionsOf(
              (models.value()?.items ?? []).map(item => ({
                id: item.id,
                label: modelOptionLabel(item),
                credential: item.credential_name,
              })),
            ),
          ),
          defaultId: computed(() => {
            const wanted = models.value()?.default_deployment_id;
            return (models.value()?.items ?? []).some(item => item.id === wanted)
              ? (wanted ?? '')
              : '';
          }),
          loading: models.isLoading,
          failed: computed(() => !!models.error()),
          reload: () => void models.reload(),
          // The course sends the choice with the confirmation.
          apply: modelId => of({ deployment_id: modelId }),
          undo: () => 'none',
          commit: () => undefined,
        },
      };
    },
  };
}
