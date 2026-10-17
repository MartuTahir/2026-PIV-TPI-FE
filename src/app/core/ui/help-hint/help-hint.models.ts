/**
 * Role as `AuthService.currentUser()` exposes it (legacy lower-case form of `Role`:
 * STUDENT → `student`, PROFESSOR → `teacher`, GESTOR → `gestor`, ADMIN → `admin`).
 */
export type HelpAudience = 'student' | 'teacher' | 'gestor' | 'admin';

/**
 * Translation keys of the steps of a help: from one to three, one sentence each.
 * More than that stops being a brief help (see G12-HU109).
 */
export type HelpStepKeys =
  readonly [string] | readonly [string, string] | readonly [string, string, string];

/**
 * Where the text comes from, e.g. `tpi-accounting@1a2b3c4:docs/accounting-modelo.md` or
 * `defined by <person>, <date>`. At least one is required: a help without a source
 * does not compile, so nobody publishes a definition that nobody can back up.
 */
export type HelpSources = readonly [string, ...string[]];

/** One help: the concept it explains, its steps and the evidence behind the text. */
export interface HelpTopic {
  /** Stable identifier of the topic inside its feature, e.g. `coins`. */
  readonly id: string;
  /** Translation key of the concept's name (title of the pop and name of the button). */
  readonly titleKey: string;
  /** Translation keys of the steps (1 to 3). */
  readonly stepKeys: HelpStepKeys;
  /** Evidence behind the text (required, see {@link HelpSources}). */
  readonly sources: HelpSources;
  /** Roles that see this help. When omitted, every role sees it. */
  readonly audience?: readonly HelpAudience[];
}
