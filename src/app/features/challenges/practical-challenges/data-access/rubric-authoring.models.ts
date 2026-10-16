/**
 * Domain models for the evaluation rubric authoring of a practical challenge
 * (G05). They mirror the camelCase view of the `EvaluationRubricController`
 * DTOs: the shared case-converter interceptor maps them to the snake_case wire,
 * and the payloads are NOT wrapped in the standard envelopes.
 */

/** How the rubric of a challenge is defined: a catalog preset or custom weights. */
export type RubricMode = 'preset' | 'custom';

/** Evaluation dimensions that carry a weight. */
export type RubricDimension = 'correctness' | 'performance' | 'complexity' | 'style';

/** Dimensions in the order they are presented. */
export const RUBRIC_DIMENSIONS: readonly RubricDimension[] = [
  'correctness',
  'performance',
  'complexity',
  'style',
];

/** Integer weights from 0 to 100 that add up to exactly 100. A weight of 0 turns the dimension off. */
export type RubricWeights = Readonly<Record<RubricDimension, number>>;

/**
 * Body of `PUT /challenges/{id}/evaluation-rubric`. `weights` travels only in
 * `custom` mode; `presetName` and `presetVersion` are always required.
 */
export interface EvaluationRubricRequest {
  readonly mode: RubricMode;
  readonly presetName: string;
  readonly presetVersion: number;
  readonly weights?: RubricWeights;
}

/**
 * Evaluation rubric as the backend resolves it, both for a challenge and for
 * each entry of the preset catalog (`GET /evaluation-profiles`).
 * `correctnessThreshold` is owned by the profile and is read-only.
 */
export interface EvaluationRubricResponse {
  readonly mode: RubricMode;
  readonly evaluationProfileId: string;
  readonly profileName: string;
  readonly profileVersion: number;
  readonly presetName: string;
  readonly presetVersion: number;
  readonly language: string;
  readonly correctnessThreshold: number;
  readonly weights: RubricWeights;
}
