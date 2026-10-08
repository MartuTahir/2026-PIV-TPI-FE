import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';

import { CreateLlmModelRequest, LlmModel } from './llm-model.models';

/** Endpoint of the LLM models facade owned by the Backoffice. */
export const LLM_MODELS_ENDPOINT = '/backoffice/llm/models';

/**
 * Data-access service of the LLM models slice: the model catalog and the
 * lifecycle actions (create, activate, retire) over the Backoffice facade,
 * which delegates to llm-service (T07). The facade speaks snake_case on the
 * wire (BE #115), so every call goes through the global case converter while
 * the code keeps camelCase.
 * wire, so every call goes through the global case converter.
 */
@Injectable({ providedIn: 'root' })
export class LlmModelsService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Reactive query of the deployed evaluator models.
   *
   * @returns the model catalog; undefined while it is loading.
   */
  modelsResource(): HttpResourceRef<LlmModel[] | undefined> {
    return this.httpService.resource<LlmModel[]>(() => LLM_MODELS_ENDPOINT);
  }

  /**
   * Registers a new model (deploy) in PENDING_REVIEW.
   *
   * @param request the model data.
   * @returns the deployed model.
   */
  create(request: CreateLlmModelRequest): Observable<LlmModel> {
    return this.httpService.post<LlmModel, CreateLlmModelRequest>(LLM_MODELS_ENDPOINT, request);
  }

  /**
   * Activates a model, moving the previous active model of its function.
   *
   * @param modelId the model id.
   * @returns the activated model.
   */
  activate(modelId: string): Observable<LlmModel> {
    return this.httpService.post<LlmModel, void>(
      `${LLM_MODELS_ENDPOINT}/${encodeURIComponent(modelId)}/activate`,
      undefined,
    );
  }

  /**
   * Deletes (retires) a model.
   *
   * @param modelId the model id.
   */
  retire(modelId: string): Observable<void> {
    return this.httpService.delete<void>(`${LLM_MODELS_ENDPOINT}/${encodeURIComponent(modelId)}`);
  }
}
