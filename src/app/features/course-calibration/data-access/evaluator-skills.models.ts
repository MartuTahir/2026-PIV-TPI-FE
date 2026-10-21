/**
 * Wire types of the evaluator skills and the context estimate of llm-service
 * (`/api/llm/courses/{id}/evaluator-skills`, `/api/llm/evaluator-skills/{key}/content` and
 * `/api/llm/evaluator-skill-context/estimate`). Snake_case like the rest of the calibration wire.
 */

/** A skill of the evaluator; the course list says whether it is on for that course. */
export interface EvaluatorSkill {
  skill_key: string;
  name: string;
  description: string;
  tool_type?: string | null;
  is_active: boolean;
  version?: number;
  visibility?: string;
  state?: string;
  tags?: string[];
  is_favorite?: boolean;
}

/** The text a skill adds to the evaluator prompt, read on demand. */
export interface EvaluatorSkillContent {
  skill_key: string;
  name: string;
  system_instruction: string;
  version: number;
  content_hash?: string;
}

/** Tokens the evaluator context would take, per component and in total. */
export interface ContextEstimate {
  model: string;
  estimated_tokens: number;
  limit_tokens: number;
  components: Record<string, number>;
  /** False when the server only approximated the count (about four characters per token). */
  exact_tokenizer: boolean;
  within_limit: boolean;
}

/** Component key of the Golden Set cases in an estimate. */
export const CASES_COMPONENT = 'golden_set_cases';
/** Prefix of a skill's component key in an estimate. */
export const SKILL_COMPONENT_PREFIX = 'skill_';

/**
 * Past this share of the limit the estimate warns before it is exceeded.
 */
export const ESTIMATE_WARNING_RATIO = 0.8;

/** Where an estimate stands against the limit. */
export type EstimateTone = 'success' | 'warning' | 'danger';

/**
 * @param estimate a context estimate
 * @returns `danger` past the limit, `warning` close to it, `success` otherwise
 */
export function estimateTone(estimate: ContextEstimate): EstimateTone {
  if (!estimate.within_limit || estimate.estimated_tokens > estimate.limit_tokens) {
    return 'danger';
  }
  return estimate.estimated_tokens > estimate.limit_tokens * ESTIMATE_WARNING_RATIO
    ? 'warning'
    : 'success';
}

/**
 * @param keys skill keys in any order
 * @returns the same keys, once each and sorted, so two selections compare as text
 */
export function skillSelectionKey(keys: Iterable<string>): string {
  return [...new Set(keys)].sort().join('|');
}
