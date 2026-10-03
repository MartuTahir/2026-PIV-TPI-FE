/**
 * LLM function a model is configured for.
 */
export type LlmFunction = 'TUTOR' | 'EVALUATOR' | 'GENERATOR' | 'MODERATOR';

/**
 * Lifecycle status of an LLM model.
 */
export type LlmModelStatus =
  'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'ACTIVE' | 'RESERVE' | 'RETIRED';

/**
 * Evaluator model as the Backoffice facade exposes it (LlmModelDto of the
 * backend): the provider is a display name resolved server-side from the
 * credential, so it travels as a single string.
 */
export interface LlmModel {
  /** Model id (deployment id of llm-service). */
  id: string;

  /** Provider display name, e.g. "openai". */
  provider: string;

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
}

/**
 * Request to register a new LLM model (backend DeployModelRequestDto).
 */
export interface CreateLlmModelRequest {
  credentialId: string;
  modelName: string;
  modelVersion: string;
  function: LlmFunction;
  temperature: number;
  maxTokens: number;
}
