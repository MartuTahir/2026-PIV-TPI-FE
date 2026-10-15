import { InjectionToken, Signal, signal } from '@angular/core';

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
 * `definido por <persona>, <fecha>`. At least one is required: a help without a source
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

/** The pet that explains the help to a student. */
export interface HelpMascot {
  /** Value of the avatar's `pet` field (e.g. `fox`). */
  readonly kind: string;
  /** Variant of the pet when it has one (e.g. the chicken's `A` / `B`). */
  readonly variant?: string;
}

/**
 * Where the pop gets the student's equipped pet from. Only students see the mascot (the
 * component checks the role), so this source never needs to know about roles.
 */
export interface HelpMascotSource {
  /** The equipped pet, or `null` when there is none (or it is not available yet). */
  readonly mascot: Signal<HelpMascot | null>;
}

/**
 * Mascot source of the help. Until Roadmap delivers the contract of the equipped pet the
 * default has no mascot, so the pop works without it. Activating the mascot is providing
 * a real source for this token: no consumer of `app-help-hint` changes.
 */
export const HELP_MASCOT_SOURCE = new InjectionToken<HelpMascotSource>('HELP_MASCOT_SOURCE', {
  providedIn: 'root',
  factory: (): HelpMascotSource => ({ mascot: signal<HelpMascot | null>(null).asReadonly() }),
});
