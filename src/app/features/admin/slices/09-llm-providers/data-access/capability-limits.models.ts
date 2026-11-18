/**
 * Limits of a model (context window and tokenizer) that calibration needs. llm-service takes them
 * from the provider's catalog; when the provider does not publish them (OpenCode Go, OpenAI,
 * Anthropic) an administrator loads them by hand.
 */

/** Where the certified limits come from. */
export type CapabilityLimitsSource = 'PROVIDER' | 'MANUAL';

/**
 * The limits a registered model reports. This is the ONLY place that names the field and its
 * shape (`capability_limits` on each model of a provider credential): adjust here if the backend
 * contract uses another name.
 */
export interface CapabilityLimits {
  readonly certified: boolean;
  readonly source: CapabilityLimitsSource | null;
  readonly contextWindowTokens?: number;
  readonly tokenizerId?: string;
}

/** Key of the model's limits in the llm-service answer (already camelCased by the interceptor). */
export const CAPABILITY_LIMITS_FIELD = 'capabilityLimits';

/** Body of the manual load: same ranges as llm-service. */
export interface CapabilityLimitsInput {
  readonly contextWindowTokens: number;
  readonly tokenizerId: string;
  readonly reason: string;
}

/** What `PUT .../capability-limits` answers: the stored snapshot. */
export interface CapabilityLimitsSnapshot {
  readonly contextWindowTokens: number;
  readonly tokenizerId: string;
  readonly source: 'MANUAL';
  readonly declaredByUserId?: string;
  readonly reason?: string;
  readonly observedAt?: string;
}

export const CONTEXT_WINDOW_MIN = 1024;
export const CONTEXT_WINDOW_MAX = 10_000_000;
export const REASON_MIN = 10;
export const REASON_MAX = 500;

/** A tokenizer the platform can count with: id sent to llm-service and its i18n label key. */
export interface TokenizerOption {
  readonly id: string;
  readonly labelKey: string;
}

/** Tokenizers offered in the form. Ids are assumed (see the delivery notes); adjust here. */
export const TOKENIZER_OPTIONS: readonly TokenizerOption[] = [
  { id: 'o200k_base', labelKey: 'admin.llm.providers.limits.tokenizers.o200k' },
  { id: 'cl100k_base', labelKey: 'admin.llm.providers.limits.tokenizers.cl100k' },
  { id: 'claude', labelKey: 'admin.llm.providers.limits.tokenizers.claude' },
  { id: 'deepseek', labelKey: 'admin.llm.providers.limits.tokenizers.deepseek' },
  { id: 'llama3', labelKey: 'admin.llm.providers.limits.tokenizers.llama3' },
];

/** Visible state of a model's limits. */
export type LimitsState = 'provider' | 'manual' | 'missing';

/**
 * @param limits what the model reports, absent when llm-service sent nothing
 * @returns the state the panel shows: no certified limits counts as missing
 */
export function limitsState(limits: CapabilityLimits | null | undefined): LimitsState {
  if (!limits?.certified) {
    return 'missing';
  }
  return limits.source === 'MANUAL' ? 'manual' : 'provider';
}

/** Field errors as i18n keys; empty when the value is valid. */
export interface LimitsFormErrors {
  readonly contextWindow: string | null;
  readonly tokenizer: string | null;
  readonly reason: string | null;
}

/**
 * @param contextWindow text typed in the context window field
 * @param tokenizerId chosen tokenizer
 * @param reason typed reason
 * @returns the error key of each field (null when valid), with the backend's ranges
 */
export function validateLimits(
  contextWindow: string,
  tokenizerId: string,
  reason: string,
): LimitsFormErrors {
  const text = contextWindow.trim();
  const tokens = Number(text);
  let windowError: string | null = null;
  if (!text) {
    windowError = 'admin.llm.providers.limits.errors.windowRequired';
  } else if (!Number.isInteger(tokens)) {
    windowError = 'admin.llm.providers.limits.errors.windowInteger';
  } else if (tokens < CONTEXT_WINDOW_MIN || tokens > CONTEXT_WINDOW_MAX) {
    windowError = 'admin.llm.providers.limits.errors.windowRange';
  }
  const length = reason.trim().length;
  let reasonError: string | null = null;
  if (!length) {
    reasonError = 'admin.llm.providers.limits.errors.reasonRequired';
  } else if (length < REASON_MIN) {
    reasonError = 'admin.llm.providers.limits.errors.reasonShort';
  } else if (length > REASON_MAX) {
    reasonError = 'admin.llm.providers.limits.errors.reasonLong';
  }
  return {
    contextWindow: windowError,
    tokenizer: tokenizerId ? null : 'admin.llm.providers.limits.errors.tokenizerRequired',
    reason: reasonError,
  };
}

/** @returns whether every field is valid */
export function limitsValid(errors: LimitsFormErrors): boolean {
  return !errors.contextWindow && !errors.tokenizer && !errors.reason;
}

/**
 * @param status HTTP status of a failed save or removal
 * @returns the i18n key that explains it (409: the provider already publishes the data)
 */
export function limitsFailureKey(status: number): string {
  switch (status) {
    case 400:
      return 'admin.llm.providers.limits.errors.badRequest';
    case 403:
      return 'admin.llm.providers.limits.errors.forbidden';
    case 404:
      return 'admin.llm.providers.limits.errors.notFound';
    case 409:
      return 'admin.llm.providers.limits.errors.providerPublishes';
    default:
      return 'admin.llm.providers.limits.errors.failed';
  }
}
