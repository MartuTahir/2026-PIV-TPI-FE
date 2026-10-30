/** Learner-safe view of LLM's published AI-use evaluation, proxied by Practical. */
export interface AiEvaluation {
  attemptId: string;
  courseCohortId: string;
  /** Original evaluation, on a 0–100 scale; independent of the technical quality. */
  score: number;
  /** Optional teacher-corrected total; the dimensions still describe the original evaluation. */
  currentScore: number | null;
  rubricVersionId: string;
  evaluatedAt: string;
  dimensions: readonly AiEvaluationDimension[];
}

export interface AiEvaluationDimension {
  key: string;
  label: string;
  weight: number | null;
  score: number;
  justification: string | null;
}
