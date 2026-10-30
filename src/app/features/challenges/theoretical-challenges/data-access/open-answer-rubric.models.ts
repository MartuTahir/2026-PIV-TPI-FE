/** The longest grading criterion the back accepts for an open question (D19). */
export const MAX_GRADING_INSTRUCTIONS_LENGTH = 4000;

/**
 * Which predefined rubric a criterion started from (D19). It is provenance: the back needs both
 * fields or rejects it, and it only makes sense while the text is still the one of that rubric.
 */
export interface RubricRef {
  readonly id: string;
  readonly version: number;
}

/** A predefined rubric for open questions, from `GET /llm/v1/open-answer-rubrics`. */
export interface OpenAnswerRubric extends RubricRef {
  readonly title: string;
  readonly description: string;
  /** The text the professor starts from; it is copied into the question's criterion. */
  readonly gradingInstructions: string;
  /** The one offered by default on a new question. */
  readonly default: boolean;
}

/** The catalog of predefined rubrics. */
export interface OpenAnswerRubricCatalog {
  readonly rubrics: readonly OpenAnswerRubric[];
}

/**
 * What the assistant needs to improve a rubric (L5). It never carries student answers: only
 * what the professor wrote.
 */
export interface RubricSuggestionRequest {
  readonly questionStatement: string;
  /** The rubric the professor already wrote; left out to ask for a first draft. */
  readonly gradingInstructions?: string;
  readonly referenceAnswer?: string;
}

/** A rubric proposed by the assistant. It is only a proposal: nothing is saved by asking. */
export interface RubricSuggestion {
  readonly gradingInstructions: string;
  /** Why the assistant wrote it that way, for the professor. */
  readonly rationale: string;
  readonly model: string;
  readonly promptVersion: string;
}
