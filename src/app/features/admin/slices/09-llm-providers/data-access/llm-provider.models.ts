/**
 * Summary of an LLM provider supported by the platform.
 */
export interface ProviderSummary {
  key: string;
  name: string;
  description: string;
}

/**
 * Summary of a configured provider credential.
 * Secret material is strictly masked (never plaintext).
 */
export interface ProviderCredentialSummary {
  id: string;
  providerKey: string;
  displayName: string;
  active: boolean;
  maskedSecret: string;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Payload to register a new provider credential.
 */
export interface CreateProviderCredentialRequest {
  providerKey: string;
  displayName: string;
  apiKey: string;
}

/**
 * Discovered model definition via active credential.
 */
export interface DiscoveredModel {
  modelId: string;
  displayName: string;
  contextWindow?: number;
  maxOutputTokens?: number;
}

/**
 * Request payload to test model connectivity.
 */
export interface TestModelRequest {
  modelId: string;
}

/**
 * Connectivity test outcome.
 */
export interface TestModelResponse {
  modelId: string;
  status: string;
  latencyMs: number;
  errorMessage?: string;
}
