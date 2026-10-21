import { InjectionToken } from '@angular/core';

import { environment } from '../../../../../../../environments/environment';
import { DryRunTarget } from './dry-run.models';

/**
 * Target resolver that knows no challenge: the default of `DRY_RUN_TARGET`.
 * @returns null, always
 */
export const NO_DRY_RUN_TARGET = (): DryRunTarget | null => null;

/**
 * FICTIONAL model solution and tests, served to every challenge only by the local `preview`
 * configuration (`ng serve -c preview`). The repos do not exist; the shas only satisfy the
 * backend's `^[0-9a-f]{40}$` check so the mock can answer the dry-run.
 */
export const PREVIEW_DRY_RUN_TARGET: DryRunTarget = {
  source: {
    repo: 'preview/auto-grading-solution',
    sha: '0123456789abcdef0123456789abcdef01234567',
  },
  tests: {
    repo: 'preview/auto-grading-tests',
    sha: 'fedcba9876543210fedcba9876543210fedcba98',
    path: 'tests',
  },
};

/**
 * Picks the resolver for the environment.
 * @param fixtureEnabled whether the app runs with the `preview` fixture
 * @returns the resolver that serves the fictional target, or the one that knows no challenge
 */
export const dryRunTargetFor = (
  fixtureEnabled: boolean,
): ((challengeId: string) => DryRunTarget | null) =>
  fixtureEnabled ? (): DryRunTarget => PREVIEW_DRY_RUN_TARGET : NO_DRY_RUN_TARGET;

/**
 * Resolves where the model solution and the private tests of a challenge live. G05 has not
 * defined that data yet, so the default provider answers `null` and the dry-run button stays
 * disabled with its reason. Only the `preview` configuration (`environment.dryRunFixture`) answers
 * a fictional fixture, so the button can be tried against the practical mock; the default
 * development serve and production never do. When G05 defines the data, only the provider changes.
 */
export const DRY_RUN_TARGET = new InjectionToken<(challengeId: string) => DryRunTarget | null>(
  'DRY_RUN_TARGET',
  {
    providedIn: 'root',
    factory: (): ((challengeId: string) => DryRunTarget | null) =>
      dryRunTargetFor(environment.dryRunFixture),
  },
);
