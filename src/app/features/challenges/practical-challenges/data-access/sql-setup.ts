/**
 * Model of the setup wizard of an SQL challenge: its three steps and the longest name the engine
 * takes. Nothing in the setup is required: the wizard saves whatever the professor wrote.
 */

/** Longest name of a challenge the engine accepts. */
export const SQL_TITLE_MAX_LENGTH = 100;

/** The steps of the wizard, in order. */
export const SQL_SETUP_STEPS = ['statement', 'data', 'grading'] as const;
