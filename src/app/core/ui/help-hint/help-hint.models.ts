/**
 * Translation keys of the steps of a help: from one to three, one sentence each.
 * More than that stops being a brief help (see G12-HU109).
 */
export type HelpStepKeys =
  readonly [string] | readonly [string, string] | readonly [string, string, string];

/**
 * Where the text comes from, e.g. `tpi-accounting@1a2b3c4:docs/accounting-modelo.md` or
 * `defined by <person>, <date>`. At least one is required. Each feature keeps them in its own
 * `help-sources.ts`, typed with one entry per topic: a help without a source does not compile, and
 * the file is read only by the spec, so the evidence does not travel in the bundle.
 */
export type HelpSources = readonly [string, ...string[]];

/** One help: the concept it explains and its steps. */
export interface HelpTopic {
  /** Stable identifier of the topic inside its feature, e.g. `coins`. */
  readonly id: string;
  /** Translation key of the concept's name (title of the pop and name of the button). */
  readonly titleKey: string;
  /** Translation keys of the steps (1 to 3). */
  readonly stepKeys: HelpStepKeys;
}
