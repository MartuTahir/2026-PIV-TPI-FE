import { HttpResourceRef } from '@angular/common/http';
import {
  Injectable,
  Injector,
  inject,
  runInInjectionContext,
  type ResourceRef,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { Observable, catchError, of } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { skipErrorToast } from '../../../../core/http/http-context-tokens';

import { CONTENTS_PATH } from './content-catalog.service';
import {
  ChallengeAudience,
  ChallengeAudienceSelection,
  ChallengeEligibility,
  SaveChallengeAudienceRequest,
} from './challenge-audience.models';

/**
 * Audience of a theoretical challenge: who may start it. The professor edits it; the student's
 * intro reads whether they are in it. The backend applies the restriction when the attempt starts.
 * All the routes and the JSON mapping live here, so a change of the contract touches one file.
 */
@Injectable({ providedIn: 'root' })
export class ChallengeAudienceService {
  private readonly httpService = inject(HttpGenericService);
  private readonly injector = inject(Injector);

  /**
   * Replaces the audience of a challenge. An empty selection means every student.
   * @param challengeId the challenge
   * @param selection the groups and students that may start it
   * @param quiet true when the caller shows the failure itself, so the global toast stays silent
   * @returns the audience the backend stored
   */
  saveAudience(
    challengeId: string,
    selection: ChallengeAudienceSelection,
    quiet = false,
  ): Observable<ChallengeAudience> {
    const body: SaveChallengeAudienceRequest = {
      groups: [...selection.groups],
      students: [...selection.students],
    };
    return this.httpService.put<ChallengeAudience, SaveChallengeAudienceRequest>(
      audiencePath(challengeId),
      body,
      quiet ? { context: skipErrorToast() } : undefined,
    );
  }

  /**
   * Reads the audience of a challenge as a resource: it re-reads when the id changes, and reads
   * nothing while the id is undefined (the drawer that edits it is closed).
   * @param challengeId a function returning the challenge id, or undefined to read nothing
   * @returns the resource with the audience
   */
  audienceResource(
    challengeId: () => string | undefined,
  ): HttpResourceRef<ChallengeAudience | undefined> {
    return this.httpService.resource<ChallengeAudience>(() => {
      const id = challengeId();
      return id ? { url: audiencePath(id), context: skipErrorToast() } : undefined;
    });
  }

  /**
   * Reads whether the student asking may start the challenge. It follows the challenge id, so it
   * re-reads when the id changes.
   * @param challengeId a function returning the challenge id, or undefined to read nothing
   * @returns the resource with the eligibility, quiet: the intro decides what to show on failure
   */
  getEligibility(
    challengeId: () => string | undefined,
  ): ResourceRef<ChallengeEligibility | undefined> {
    return runInInjectionContext(this.injector, () =>
      rxResource({
        params: () => challengeId(),
        stream: ({ params: id }) =>
          id
            ? this.httpService
                .get<ChallengeEligibility>(eligibilityPath(id), { context: skipErrorToast() })
                .pipe(
                  // A stale service without the route (or any failed read) does not restrict the
                  // start: the Motor gate is still the authority and answers the attempt request.
                  catchError(() => of({ eligible: true, reason: null })),
                )
            : of(undefined),
      }),
    );
  }
}

/**
 * Path of whether a student may start one challenge.
 * @param challengeId the challenge
 * @returns the path below the API base
 */
function eligibilityPath(challengeId: string): string {
  return `${CONTENTS_PATH}/by-challenge/${encodeURIComponent(challengeId)}/eligibility`;
}

/**
 * Path of the audience of one challenge.
 * @param challengeId the challenge
 * @returns the path below the API base
 */
function audiencePath(challengeId: string): string {
  return `${CONTENTS_PATH}/by-challenge/${encodeURIComponent(challengeId)}/audience`;
}
