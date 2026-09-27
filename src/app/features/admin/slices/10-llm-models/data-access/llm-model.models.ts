/**
 * LLM function a model is configured for.
 */
export type LlmFunction = 'TUTOR' | 'EVALUATOR' | 'GENERATOR' | 'MODERATOR';

/**
 * Lifecycle status of an LLM model.
 */
export type LlmModelStatus =
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'ACTIVE'
  | 'RESERVE'
  | 'RETIRED';

/**
 * LLM model registered in the backoffice.
 */
export interface LlmModel {
  /** Model id. */
  id: string;

  /** Provider id the model belongs to, when the facade exposes it. */
  providerId?: string;

  /** Provider display name. */
  providerName?: string;

  /** Model name, e.g. "claude-sonnet". */
  modelName: string;

  /** Model version, e.g. "2026-06". */
  modelVersion: string;

  /** Function this model is configured for. */
  function: LlmFunction;

  /** Sampling temperature. */
  temperature: number;

  /** Maximum tokens per call. */
  maxTokens: number;

  /** Lifecycle status. */
  status: LlmModelStatus;

  /** Creation instant, ISO-8601. */
  createdAt?: string;
}

/**
 * Request to register a new LLM model.
 */
export interface CreateLlmModelRequest {
  credentialId: string;
  modelName: string;
  modelVersion: string;
  function: LlmFunction;
  temperature: number;
  maxTokens: number;
}