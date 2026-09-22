import { HttpHeaders } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';

import { Observable, catchError, concatMap, finalize, of, throwError } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';

import { httpStatus } from './attempt-workspace.state';
import {
  AttemptDetail,
  // DRAFT OFF: backend dropped draft. Restore on Git integration.
  // AttemptDraftSavePayload,
  AttemptOpenContext,
  PracticalChallengeDetail,
} from './practical-challenges.models';

/**
 * API path of the practical-challenge microservice. `HttpGenericService`
 * prefixes it with `environment.apiUrl` (`/api`), and the dev proxy / gateway
 * routes it to the service.
 */
export const PRACTICAL_CHALLENGE_API_PATH = '/practical-challenge';

/**
 * Builds the collection endpoint that registers attempts.
 * @returns the attempts endpoint
 */
export const attemptsEndpoint = (): string => `${PRACTICAL_CHALLENGE_API_PATH}/attempts`;

/**
 * Builds the endpoint that retrieves an attempt context by attempt id.
 * @param intentoId attempt identifier
 * @returns the attempt endpoint
 */
export const attemptEndpoint = (intentoId: string): string => `${attemptsEndpoint()}/${intentoId}`;

// DRAFT OFF: backend dropped draft. Restore on Git integration.
// /**
//  * Builds the endpoint that persists the code draft of an attempt.
//  * @param intentoId attempt identifier
//  * @returns the attempt draft endpoint
//  */
// export const attemptDraftEndpoint = (intentoId: string): string =>
//   `${attemptEndpoint(intentoId)}/draft`;

/**
 * Builds the endpoint that retrieves a practical challenge by id.
 * @param desafioId challenge identifier
 * @returns the challenge endpoint
 */
export const challengeEndpoint = (desafioId: string): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/challenges/${desafioId}`;

/**
 * Access to the practical-challenge attempt context.
 *
 * Reads are declarative `httpResource` queries. Mutations are imperative and
 * event-driven: registering the attempt context idempotently on first open and
 * saving the student's code draft.
 */
@Injectable({ providedIn: 'root' })
export class PracticalChallengesService {
  private readonly httpService = inject(HttpGenericService);
  private readonly attemptId = signal<string | undefined>(undefined);
  private readonly challengeId = signal<string | undefined>(undefined);
  private readonly contextsBeingEnsured = new Map<string, Observable<AttemptDetail>>();

  private readonly jsonHeaders = new HttpHeaders({ 'Content-Type': 'application/json' });

  /**
   * Attempt context resource. Disabled while no attempt id is selected.
   */
  readonly attempt = this.httpService.resource<AttemptDetail>(() => {
    const intentoId = this.attemptId();
    return intentoId ? attemptEndpoint(intentoId) : undefined;
  });

  /**
   * Challenge modality/resource resource. Disabled while no challenge id is
   * selected.
   */
  readonly challenge = this.httpService.resource<PracticalChallengeDetail>(() => {
    const desafioId = this.challengeId();
    return desafioId ? challengeEndpoint(desafioId) : undefined;
  });

  /**
   * Selects the attempt and challenge to load. Repeated selections of the same
   * identifiers are safe: they resolve to the same single context.
   * @param context opening identifiers to select
   */
  select(context: AttemptOpenContext): void {
    this.attemptId.set(context.intentoId);
    this.challengeId.set(context.desafioId);
  }

  /**
   * Reloads both resources, used by the transient-error retry action.
   */
  reload(): void {
    this.attempt.reload();
    this.challenge.reload();
  }

  /**
   * Makes sure the attempt context exists, registering it when it does not.
   *
   * The flow mirrors the opening notice of the epic: when the attempt is not
   * found locally, G05 registers it on the microservice. Duplicate registrations
   * (same attempt id, repeated or concurrent notices) collapse into a single
   * request thanks to an in-flight guard, so a replayed notice never duplicates
   * the context.
   * @param context opening identifiers coming from the notice
   * @returns the attempt detail once the context is resolved
   */
  ensureContext(context: AttemptOpenContext): Observable<AttemptDetail> {
    const { intentoId } = context;
    const inFlight = this.contextsBeingEnsured.get(intentoId);
    if (inFlight) {
      return inFlight;
    }
    const request = this.resolveOrRegisterContext(context).pipe(
      finalize(() => this.contextsBeingEnsured.delete(intentoId)),
    );
    this.contextsBeingEnsured.set(intentoId, request);
    return request;
  }

  // DRAFT OFF: backend dropped draft. Restore on Git integration.
  // /**
  //  * Persists the code draft of an attempt, replacing its content.
  //  * @param attemptId attempt identifier
  //  * @param content draft content to persist
  //  * @returns the updated attempt detail
  //  */
  // saveDraft(attemptId: string, content: string): Observable<AttemptDetail> {
  //   const payload: AttemptDraftSavePayload = { content };
  //   return this.httpService.put<AttemptDetail, AttemptDraftSavePayload>(
  //     attemptDraftEndpoint(attemptId),
  //     payload,
  //   );
  // }

  private resolveOrRegisterContext(context: AttemptOpenContext): Observable<AttemptDetail> {
    return this.httpService.get<AttemptDetail>(attemptEndpoint(context.intentoId)).pipe(
      catchError((error: unknown) => {
        if (httpStatus(error) !== 404) {
          return throwError(() => error);
        }
        return this.registerAttempt(context).pipe(
          catchError((registerError: unknown) =>
            httpStatus(registerError) === 409 ? of(undefined) : throwError(() => registerError),
          ),
          concatMap(() => this.httpService.get<AttemptDetail>(attemptEndpoint(context.intentoId))),
        );
      }),
    );
  }

  /**
   * Registers the attempt context on the microservice.
   *
   * The payload travels as a raw JSON string because the shared case-converter
   * interceptor rewrites object bodies to snake_case, while the
   * tpi-practical-challenge contract is camelCase. A 409 response means the
   * attempt already existed (duplicate notice), which the caller treats as a
   * success path.
   * @param context opening identifiers coming from the notice
   * @returns the registration response
   */
  private registerAttempt(context: AttemptOpenContext): Observable<unknown> {
    const body = JSON.stringify({
      attemptId: context.intentoId,
      practicalChallengeId: context.desafioId,
      studentId: context.alumnoId,
    });
    return this.httpService.post<unknown, string>(attemptsEndpoint(), body, {
      headers: this.jsonHeaders,
    });
  }
}
