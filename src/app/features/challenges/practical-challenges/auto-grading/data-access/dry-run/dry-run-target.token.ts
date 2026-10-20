import { InjectionToken } from '@angular/core';

import { DryRunTarget } from './dry-run.models';

/**
 * Target resolver that knows no challenge: the default of `DRY_RUN_TARGET`.
 * @returns null, always
 */
export const NO_DRY_RUN_TARGET = (): DryRunTarget | null => null;

/**
 * Resolves where the model solution and the private tests of a challenge live. G05 has not
 * defined that data yet, so the default provider answers `null` and the dry-run button stays
 * disabled with its reason; local dev and specs provide fixture values. When G05 defines the data,
 * only the provider changes.
 */
export const DRY_RUN_TARGET = new InjectionToken<(challengeId: string) => DryRunTarget | null>(
  'DRY_RUN_TARGET',
  { providedIn: 'root', factory: (): typeof NO_DRY_RUN_TARGET => NO_DRY_RUN_TARGET },
);
