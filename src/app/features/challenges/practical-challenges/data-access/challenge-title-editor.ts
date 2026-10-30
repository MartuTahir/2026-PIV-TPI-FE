import { Signal, computed, inject } from '@angular/core';

import { Observable, tap, throwError } from 'rxjs';

import { inlineErrors } from '../../data-access/challenge-error-message';
import { ChallengesService } from '../../data-access/challenges.service';
import { Challenge, UpdateChallengeRequest } from '../../types/challenge-response';
import { resolveChallengeSettings } from '../../types/challenge-settings';

/** Raised when the name cannot be sent because a read it needs failed or is still running. */
export class ChallengeTitleUnavailableError extends Error {
  constructor() {
    super('The challenge definition is not loaded: the name cannot be saved yet.');
    this.name = 'ChallengeTitleUnavailableError';
  }
}

/** Reads the name of a challenge from the engine and saves a new one. */
export interface ChallengeTitleEditor {
  /** Name of the latest version, once the engine answered; undefined until then. */
  readonly title: Signal<string | undefined>;
  /**
   * Saves a new name. The engine replaces the whole definition, so the rest of it travels as the
   * latest version has it, with the opening date it holds.
   * @param title the new name
   * @returns the updated challenge
   */
  rename(title: string): Observable<Challenge>;
}

/**
 * Edits the name of a challenge from a screen that does not edit the rest of its definition, such
 * as the SQL setup. It reads what the detail page reads (the identity, the versions and the
 * opening) and sends them back untouched next to the new name. Call it in an injection context.
 * @param idFn the challenge id; undefined reads nothing
 * @returns the name and the way to change it
 */
export function injectChallengeTitleEditor(idFn: () => string | undefined): ChallengeTitleEditor {
  const service = inject(ChallengesService);
  const catalog = service.getChallengeResource(idFn);
  const versions = service.getChallengeVersionsResource(idFn, inlineErrors());
  const opening = service.getChallengeOpeningResource(idFn);

  const latest = computed(() =>
    versions.hasValue() && !versions.error() ? versions.value()?.[0] : undefined,
  );

  return {
    title: computed(() => latest()?.title),
    rename(title: string): Observable<Challenge> {
      const id = idFn();
      const version = latest();
      if (!id || !version || opening.isLoading() || opening.error() || catalog.isLoading()) {
        return throwError(() => new ChallengeTitleUnavailableError());
      }
      const identity = catalog.hasValue() && !catalog.error() ? catalog.value() : undefined;
      const payload: UpdateChallengeRequest = {
        title,
        description: version.description ?? '',
        difficulty: version.difficulty,
        retries: version.retries,
        approvalThreshold: version.approvalThreshold,
        dueDate: version.dueDate ?? null,
        opensAt: opening.value()?.opensAt ?? null,
        settings: resolveChallengeSettings(version.settings),
        baseVersion: identity?.currentVersion ?? version.versionNumber,
      };
      // The setup reports the failure next to its save, so the global toast stays quiet.
      return service.updateChallenge(id, payload, { context: inlineErrors() }).pipe(
        tap(() => {
          versions.reload();
          catalog.reload();
        }),
      );
    },
  };
}
