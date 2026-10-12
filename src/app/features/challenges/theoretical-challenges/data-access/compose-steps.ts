/**
 * The steps of the quiz composition, in order. The game mode goes first because the questions
 * step depends on it: the arcade mechanic of each question and the open-answer notice only
 * exist in the arcade mode.
 */
export const COMPOSE_STEPS = ['mode', 'questions', 'points', 'review'] as const;

export type ComposeStepId = (typeof COMPOSE_STEPS)[number];

export const MODE_STEP = COMPOSE_STEPS.indexOf('mode');
export const QUESTIONS_STEP = COMPOSE_STEPS.indexOf('questions');
export const POINTS_STEP = COMPOSE_STEPS.indexOf('points');
export const REVIEW_STEP = COMPOSE_STEPS.indexOf('review');
