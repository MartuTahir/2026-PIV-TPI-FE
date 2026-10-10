/**
 * Raw provider DTO received from the backend.
 */
export interface RawProviderDto {
  key?: string;
  providerKey?: string;
  name?: string;
  displayName?: string;
  description?: string;
  status?: string;
}

/**
 * Summary of an LLM provider supported by the platform.
 */
export interface ProviderSummary {
  key: string;
  name: string;
  description?: string;
  providerKey?: string;
  displayName?: string;
  status?: string;
}

/**
 * Raw credential DTO received from the backend.
 */
export interface RawCredentialDto {
  id?: string;
  credentialId?: string;
  providerKey?: string;
  displayName?: string;
  active?: boolean;
  status?: string;
  maskedSecret?: string;
  createdAt?: string;
  updatedAt?: string;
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
  credentialId?: string;
  status?: string;
}

/**
 * Payload to register a new provider credential.
 */
export interface CreateProviderCredentialRequest {
  providerKey: string;
  displayName: string;
  apiKey: string;
  configuration?: Record<string, string>;
  secrets?: Record<string, string>;
}

/**
 * Raw discovered model DTO received from the backend.
 */
export interface RawDiscoveredModelDto {
  modelId?: string;
  displayName?: string;
  name?: string;
  contextWindow?: number;
  maxOutputTokens?: number;
  description?: string;
}

/**
 * Discovered model definition via active credential.
 */
export interface DiscoveredModel {
  modelId: string;
  displayName: string;
  contextWindow?: number;
  maxOutputTokens?: number;
  name?: string;
  description?: string;
}

/**
 * Request payload to test model connectivity.
 */
export interface TestModelRequest {
  modelId: string;
  slot?: number;
}

/**
 * Raw test model response DTO received from the backend.
 */
export interface RawTestModelResponseDto {
  modelId?: string;
  status?: string;
  success?: boolean;
  latencyMs?: number;
  errorMessage?: string;
  message?: string;
}

/**
 * Connectivity test outcome.
 */
export interface TestModelResponse {
  modelId: string;
  status: string;
  latencyMs: number;
  errorMessage?: string;
  success?: boolean;
  message?: string;
}

/**
 * Default constant mask for secrets (never derived from plaintext).
 */
export const DEFAULT_MASKED_SECRET = '••••••••';

/**
 * Converts a backend or mock provider item into a typed ProviderSummary.
 */
export function toProviderSummary(dto: RawProviderDto): ProviderSummary {
  const key = dto.providerKey ?? dto.key ?? '';
  const name = dto.displayName ?? dto.name ?? key;
  return {
    key,
    name,
    description: dto.description ?? dto.status ?? '',
    providerKey: key,
    displayName: name,
    status: dto.status ?? 'ACTIVE',
  };
}

/**
 * Converts a backend or mock credential DTO into a typed ProviderCredentialSummary.
 */
export function toProviderCredentialSummary(dto: RawCredentialDto): ProviderCredentialSummary {
  const id = dto.id ?? dto.credentialId ?? '';
  const active = dto.active !== undefined ? Boolean(dto.active) : dto.status === 'ACTIVE';
  const maskedSecret = dto.maskedSecret ?? DEFAULT_MASKED_SECRET;
  return {
    id,
    credentialId: id,
    providerKey: dto.providerKey ?? '',
    displayName: dto.displayName ?? '',
    active,
    status: dto.status ?? (active ? 'ACTIVE' : 'DISABLED'),
    maskedSecret,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt ?? dto.createdAt,
  };
}

/**
 * Converts a backend or mock discovered model DTO into a typed DiscoveredModel.
 */
export function toDiscoveredModel(dto: RawDiscoveredModelDto): DiscoveredModel {
  const modelId = dto.modelId ?? '';
  const displayName = dto.displayName ?? dto.name ?? modelId;
  return {
    modelId,
    displayName,
    name: displayName,
    contextWindow: dto.contextWindow,
    maxOutputTokens: dto.maxOutputTokens,
    description: dto.description,
  };
}

/**
 * Discovery response. The T07 contract answers an `ApiPage` (`{ items }`); a
 * bare array is still accepted so an older backend keeps working.
 */
export type RawDiscoveredModelsResponse =
  RawDiscoveredModelDto[] | { items?: RawDiscoveredModelDto[] };

/**
 * Converts a discovery response into typed models, reading the page's `items`
 * or a bare array.
 */
export function toDiscoveredModels(
  response: RawDiscoveredModelsResponse | null,
): DiscoveredModel[] {
  const items = Array.isArray(response) ? response : (response?.items ?? []);
  return items.map(toDiscoveredModel);
}

/**
 * Converts a backend or mock connectivity test response into a typed TestModelResponse.
 */
export function toTestModelResponse(dto: RawTestModelResponseDto): TestModelResponse {
  const isOk = dto.success !== undefined ? Boolean(dto.success) : dto.status === 'OK';
  return {
    modelId: dto.modelId ?? '',
    status: isOk ? 'OK' : 'ERROR',
    success: isOk,
    latencyMs: Number(dto.latencyMs ?? 0),
    errorMessage: isOk ? undefined : (dto.errorMessage ?? dto.message ?? 'Error de conectividad'),
    message: dto.message,
  };
}
