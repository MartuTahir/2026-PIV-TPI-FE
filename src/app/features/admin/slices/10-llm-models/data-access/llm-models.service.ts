import { Injectable, signal } from '@angular/core';

import { CreateLlmModelRequest, LlmModel, LlmModelStatus } from './llm-model.models';

/** Mock catalog used until the backend LLM endpoints are available. */
const MOCK_MODELS: LlmModel[] = [
  {
    id: 'model-001',
    providerId: 'provider-001',
    providerName: 'openai',
    modelName: 'gpt-4o-mini',
    modelVersion: '2024-07-18',
    function: 'EVALUATOR',
    temperature: 0.2,
    maxTokens: 800,
    status: 'ACTIVE',
    createdAt: '2026-09-20T10:00:00Z',
  },
  {
    id: 'model-002',
    providerId: 'provider-002',
    providerName: 'anthropic',
    modelName: 'claude-sonnet',
    modelVersion: '2026-06',
    function: 'EVALUATOR',
    temperature: 0.2,
    maxTokens: 800,
    status: 'RESERVE',
    createdAt: '2026-09-20T11:00:00Z',
  },
  {
    id: 'model-003',
    providerId: 'provider-002',
    providerName: 'anthropic',
    modelName: 'claude-sonnet',
    modelVersion: '2026-06',
    function: 'TUTOR',
    temperature: 0.4,
    maxTokens: 1000,
    status: 'APPROVED',
    createdAt: '2026-09-21T09:00:00Z',
  },
  {
    id: 'model-004',
    providerId: 'provider-003',
    providerName: 'google',
    modelName: 'gemini-pro',
    modelVersion: '1.5',
    function: 'GENERATOR',
    temperature: 0.6,
    maxTokens: 2000,
    status: 'PENDING_REVIEW',
    createdAt: '2026-09-22T14:00:00Z',
  },
];

/**
 * Data-access service of the LLM models slice.
 * Serves mock data with the backend lifecycle semantics until the endpoint exists.
 */
@Injectable({ providedIn: 'root' })
export class LlmModelsService {
  /**
   * Model catalog shown in the page.
   * TODO: replace the mock with a real query once the endpoint exists:
   *   this.models = this.httpService.resource<LlmModel[]>(() => '/api/backoffice/llm/models')
   */
  readonly models = signal<LlmModel[]>(MOCK_MODELS);

  /**
   * Registers a new model in PENDING_REVIEW.
   *
   * @param request the model data.
   */
  create(request: CreateLlmModelRequest): void {
    const model: LlmModel = {
      id: this.newId(),
      ...request,
      status: 'PENDING_REVIEW',
      createdAt: new Date().toISOString(),
    };
    this.models.update(list => [...list, model]);
  }

  /**
   * Activates a model. Only APPROVED or RESERVE models can be activated; the
   * previous active model of the function becomes RESERVE.
   *
   * @param modelId the model id.
   * @throws Error when the model cannot be activated from its current status.
   */
  activate(modelId: string): void {
    const target = this.models().find(model => model.id === modelId);
    if (!target) {
      return;
    }
    if (target.status !== 'APPROVED' && target.status !== 'RESERVE') {
      throw new Error('A model can only be activated from APPROVED or RESERVE.');
    }
    this.models.update(current =>
      current.map(model => {
        if (model.id === modelId) {
          return { ...model, status: 'ACTIVE' as LlmModelStatus };
        }
        if (model.function === target.function && model.status === 'ACTIVE') {
          return { ...model, status: 'RESERVE' as LlmModelStatus };
        }
        return model;
      }),
    );
  }

  /**
   * Retires a model. An active model cannot be retired.
   *
   * @param modelId the model id.
   * @throws Error when the model is active.
   */
  retire(modelId: string): void {
    const target = this.models().find(model => model.id === modelId);
    if (!target) {
      return;
    }
    if (target.status === 'ACTIVE') {
      throw new Error('An active model cannot be retired.');
    }
    this.models.update(current =>
      current.map(model =>
        model.id === modelId ? { ...model, status: 'RETIRED' as LlmModelStatus } : model,
      ),
    );
  }

  /**
   * Generates a client-side id for the mock catalog.
   *
   * @returns a unique id.
   */
  private newId(): string {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
      return crypto.randomUUID();
    }
    return `model-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
}