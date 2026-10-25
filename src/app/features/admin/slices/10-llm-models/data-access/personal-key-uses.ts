import { LlmFunction, ModelChoice, PersonalKeyUse } from './function-models.models';

/** The course function each personal-key use runs, to look up the models recommended for it. */
export const FUNCTION_OF_USE: Readonly<Record<PersonalKeyUse, LlmFunction>> = {
  generator: 'GENERATOR',
  tutor: 'TUTOR',
  moderator: 'MODERATOR',
  authoring: 'AUTHORING',
  practical_grader: 'PRACTICAL_GRADER',
  open_answer_grader: 'OPEN_ANSWER_GRADER',
  agent: 'AGENT',
  evaluator: 'EVALUATOR',
};

/** Every use of a personal key, in the order the cards show them. */
export const PERSONAL_KEY_USES = Object.keys(FUNCTION_OF_USE) as readonly PersonalKeyUse[];

/**
 * Functions llm-service recommends a model for: a personal key only turns on those models there
 * (`RecommendedModels.admits`). Any other function takes any chat model of the key.
 */
const RECOMMENDED_ONLY: readonly LlmFunction[] = ['TUTOR', 'GENERATOR', 'MODERATOR'];

/**
 * Whether a model of the teacher's keys can be turned on for a use: only the recommended ones where
 * llm-service recommends one, the model the administration calibrated for the evaluator, and any
 * chat model elsewhere. The server stays the authority and answers 422 for the rest.
 *
 * @param use the use of the personal key
 * @param choice a model of one of the teacher's keys
 * @param evaluatorModelId model the course evaluator runs, or null while it is unknown
 * @returns whether the selector may offer it
 */
export function admitsPersonalModel(
  use: PersonalKeyUse,
  choice: ModelChoice,
  evaluatorModelId: string | null,
): boolean {
  const fn = FUNCTION_OF_USE[use];
  if (use === 'evaluator') {
    return evaluatorModelId !== null && choice.modelId === evaluatorModelId;
  }
  return !RECOMMENDED_ONLY.includes(fn) || choice.recommendedFor.includes(fn);
}

/**
 * @param use the use of the personal key
 * @returns the translation key of what to say when no model of the teacher can be turned on
 */
export function noPersonalModelsKey(use: PersonalKeyUse): string {
  if (use === 'evaluator') {
    return 'courses.aiSettings.personal.noSameModel';
  }
  return RECOMMENDED_ONLY.includes(FUNCTION_OF_USE[use])
    ? 'courses.aiSettings.personal.noRecommendedModels'
    : 'courses.aiSettings.personal.noModels';
}
