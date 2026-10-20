import { HttpContext, HttpHeaders, HttpResourceRef } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { skipCaseConversion } from '../../../../../core/interceptors/case-converter.interceptor';
import { snakeToCamel, transformKeys } from '../../../../../core/utils/case-converter.util';
import {
  BackupEntry,
  ChatModerationStatus,
  CourseAssignment,
  CourseDeployment,
  CourseOverride,
  CourseSetup,
  CourseSetupResult,
  EvaluatorDeployment,
  LlmFunction,
  SingleAssignment,
  TutorChain,
} from './function-models.models';

/** Platform-wide assignments of llm-service, through the Gateway. */
export const MODEL_ASSIGNMENTS_BASE = '/llm/model-assignments';

/** Evaluator candidates and calibration target. */
export const EVALUATOR_MODELS_BASE = '/llm/admin/evaluator-models';

/** Chat moderation providers, read only: their models come from the service configuration. */
export const CHAT_MODERATION_PROVIDERS = '/llm/admin/moderation/providers';

/** Functions with a single platform model, without backups or calibration. */
type SingleFunction = 'MODERATOR' | 'GENERATOR' | 'EMBEDDING';

/** The screen explains these read failures in place, so they raise no global toast. */
const quiet = (): HttpContext => new HttpContext().set(SKIP_ERROR_TOAST, true);

/** A list response of llm-service: `{ items: [...] }`. */
interface Page<T> {
  readonly items: readonly T[];
}

const itemsOf = <T>(raw: unknown): readonly T[] => (raw as Page<T> | null)?.items ?? [];

const idempotent = (key: string): { headers: HttpHeaders } => ({
  headers: new HttpHeaders({ 'Idempotency-Key': key }),
});

const coursePath = (courseId: string): string => `/llm/courses/${encodeURIComponent(courseId)}`;

/**
 * Which model each AI function uses: platform-wide (ADMIN) and per course (its teacher or an
 * ADMIN), ADR-027. The model catalogue itself comes from the providers API.
 */
@Injectable({ providedIn: 'root' })
export class FunctionModelsService {
  private readonly http = inject(HttpGenericService);

  /**
   * @param when whether to fetch (only the platform scope reads platform assignments)
   * @returns the Tutor principal and backups of the platform
   */
  tutorResource(when: () => boolean): HttpResourceRef<TutorChain | undefined> {
    return this.http.resource<TutorChain>(() =>
      when() ? `${MODEL_ASSIGNMENTS_BASE}/tutor/candidates` : undefined,
    );
  }

  /**
   * A function without a model answers 409 and the card shows it empty; any other failure is shown
   * by the screen, so neither raises a toast.
   *
   * @param fn Moderator, Generator or Embeddings
   * @param when whether to fetch
   * @returns the platform model of that function
   */
  singleResource(
    fn: SingleFunction,
    when: () => boolean,
  ): HttpResourceRef<SingleAssignment | undefined> {
    return this.http.resource<SingleAssignment>(() =>
      when()
        ? {
            url: `${MODEL_ASSIGNMENTS_BASE}/${fn.toLowerCase()}`,
            context: quiet(),
          }
        : undefined,
    );
  }

  /**
   * @param when whether to fetch (platform only)
   * @returns the routing of the chat moderation: providers in order, model and breaker
   */
  chatModerationResource(when: () => boolean): HttpResourceRef<ChatModerationStatus | undefined> {
    return this.http.resource<ChatModerationStatus>(() =>
      when() ? { url: CHAT_MODERATION_PROVIDERS, context: quiet() } : undefined,
    );
  }

  /**
   * @param when whether to fetch
   * @returns the evaluator in use, or null when there is none
   */
  activeEvaluatorResource(
    when: () => boolean,
  ): HttpResourceRef<EvaluatorDeployment | null | undefined> {
    return this.http.resource<EvaluatorDeployment | null>(() =>
      when() ? `${EVALUATOR_MODELS_BASE}/active` : undefined,
    );
  }

  /**
   * @param when whether to fetch
   * @returns the candidate waiting for calibration, or null
   */
  evaluatorCandidateResource(
    when: () => boolean,
  ): HttpResourceRef<EvaluatorDeployment | null | undefined> {
    return this.http.resource<EvaluatorDeployment | null>(() =>
      when() ? `${EVALUATOR_MODELS_BASE}/calibration-target` : undefined,
    );
  }

  /**
   * @param when whether to fetch
   * @returns which courses override which function ("N cursos lo personalizan")
   */
  overridesResource(when: () => boolean): HttpResourceRef<readonly CourseOverride[]> {
    return this.http.resource<readonly CourseOverride[]>(
      () => (when() ? '/llm/admin/course-model-overrides' : undefined),
      {
        defaultValue: [],
        parse: itemsOf<CourseOverride>,
      },
    ) as HttpResourceRef<readonly CourseOverride[]>;
  }

  /**
   * Saves the platform Tutor. Every model must come from a different configured provider.
   *
   * @param principal deployment of the principal
   * @param backups deployments of the backups, in order
   * @param idempotencyKey key of this submission
   * @returns the saved chain
   */
  saveTutor(
    principal: string,
    backups: readonly string[],
    idempotencyKey: string,
  ): Observable<TutorChain> {
    const entries: BackupEntry[] = backups.map((modelDeploymentId, index) => ({
      modelDeploymentId,
      priority: index + 1,
    }));
    return this.http.put<TutorChain>(
      `${MODEL_ASSIGNMENTS_BASE}/tutor/candidates`,
      { principalModelDeploymentId: principal, backups: entries },
      idempotent(idempotencyKey),
    );
  }

  /**
   * Saves the platform Moderator, Generator or Embeddings model.
   *
   * @param fn the function
   * @param deploymentId the model
   * @param idempotencyKey key of this submission
   * @returns the saved assignment
   */
  saveSingle(
    fn: SingleFunction,
    deploymentId: string,
    idempotencyKey: string,
  ): Observable<SingleAssignment> {
    return this.http.put<SingleAssignment>(
      `${MODEL_ASSIGNMENTS_BASE}/${fn.toLowerCase()}`,
      { modelDeploymentId: deploymentId },
      idempotent(idempotencyKey),
    );
  }

  /**
   * "Guardar como candidato": the evaluator in use keeps evaluating until the candidate passes
   * the calibration.
   *
   * @param deploymentId the model
   * @returns the candidate
   */
  proposeEvaluator(deploymentId: string): Observable<EvaluatorDeployment> {
    return this.http.post<EvaluatorDeployment>(
      `${EVALUATOR_MODELS_BASE}/${encodeURIComponent(deploymentId)}/select-for-calibration`,
      {},
    );
  }

  /**
   * "Descartar candidato".
   *
   * @param deploymentId the candidate
   * @returns completes when archived
   */
  dropEvaluatorCandidate(deploymentId: string): Observable<void> {
    return this.http.delete<void>(`${EVALUATOR_MODELS_BASE}/${encodeURIComponent(deploymentId)}`);
  }

  /**
   * @param courseId course (cohort) id; re-fetches when it changes
   * @returns what the course uses for each function, its own or the platform's
   */
  courseAssignmentsResource(
    courseId: () => string | undefined,
  ): HttpResourceRef<readonly CourseAssignment[]> {
    return this.http.resource<readonly CourseAssignment[]>(
      () => {
        const id = courseId();
        return id ? `${coursePath(id)}/model-assignments` : undefined;
      },
      { defaultValue: [], parse: itemsOf<CourseAssignment> },
    ) as HttpResourceRef<readonly CourseAssignment[]>;
  }

  /**
   * @param courseId course (cohort) id
   * @returns every model the course may pick: platform ones and its own keys' ones
   */
  courseDeploymentsResource(
    courseId: () => string | undefined,
  ): HttpResourceRef<readonly CourseDeployment[]> {
    return this.http.resource<readonly CourseDeployment[]>(
      () => {
        const id = courseId();
        return id ? `${coursePath(id)}/model-deployments` : undefined;
      },
      { defaultValue: [], parse: itemsOf<CourseDeployment> },
    ) as HttpResourceRef<readonly CourseDeployment[]>;
  }

  /**
   * "Personalizar para este curso". A course evaluator stays pending until its calibration.
   *
   * @param courseId the course
   * @param fn the function
   * @param principal deployment of the principal
   * @param backups deployments of the backups (Tutor only)
   * @returns the function as it stands
   */
  saveForCourse(
    courseId: string,
    fn: LlmFunction,
    principal: string,
    backups: readonly string[],
  ): Observable<CourseAssignment> {
    return this.http.put<CourseAssignment>(
      `${coursePath(courseId)}/model-assignments/${fn.toLowerCase()}`,
      {
        principalModelDeploymentId: principal,
        backups: backups.map((modelDeploymentId, index) => ({
          modelDeploymentId,
          priority: index + 1,
        })),
      },
    );
  }

  /**
   * "Usar en este curso": the key (mine or a new one), the model and the functions, all or nothing.
   * The body is sent as is: a new key carries `configuration` and `secrets` whose keys (`baseUrl`,
   * `apiKey`) must not be converted to snake_case.
   *
   * @param courseId the course
   * @param setup my key or a new one, the model and the functions
   * @param idempotencyKey key of this attempt; a retry with the same one does not load the key twice
   * @returns the key, the model and how each function stays
   */
  applyCourseSetup(
    courseId: string,
    setup: CourseSetup,
    idempotencyKey: string,
  ): Observable<CourseSetupResult> {
    const key = setup.newCredential
      ? {
          new_credential: {
            provider_key: setup.newCredential.providerKey,
            display_name: setup.newCredential.displayName,
            configuration: setup.newCredential.configuration,
            secrets: setup.newCredential.secrets,
          },
        }
      : { credential_id: setup.credentialId };
    return this.http
      .post<unknown>(
        `${coursePath(courseId)}/ai-setup`,
        {
          ...key,
          model_id: setup.modelId,
          kind: setup.kind,
          functions: setup.functions.map(fn => fn.toLowerCase()),
        },
        {
          context: skipCaseConversion(),
          headers: new HttpHeaders({ 'Idempotency-Key': idempotencyKey }),
        },
      )
      .pipe(map(raw => transformKeys(raw, snakeToCamel) as CourseSetupResult));
  }

  /**
   * "Volver a la configuración global".
   *
   * @param courseId the course
   * @param fn the function
   * @returns the function, now with `source: GLOBAL`
   */
  resetForCourse(courseId: string, fn: LlmFunction): Observable<CourseAssignment> {
    return this.http.delete<CourseAssignment>(
      `${coursePath(courseId)}/model-assignments/${fn.toLowerCase()}`,
    );
  }
}
