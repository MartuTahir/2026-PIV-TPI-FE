import { Injectable, inject, signal } from '@angular/core';

import { HttpGenericService } from '../../../../core/http';

import {
  AttemptDetail,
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
 * Builds the endpoint that retrieves an attempt context by attempt id.
 * @param intentoId attempt identifier
 * @returns the attempt endpoint
 */
export const attemptEndpoint = (intentoId: string): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/attempts/${intentoId}`;

/**
 * Builds the endpoint that retrieves a practical challenge by id.
 * @param desafioId challenge identifier
 * @returns the challenge endpoint
 */
export const challengeEndpoint = (desafioId: string): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/challenges/${desafioId}`;

/**
 * Read-only access to the practical-challenge attempt context.
 *
 * This MVP only reads: the attempt context is assumed to have been registered
 * by Tema 03, so opening an attempt is an idempotent read keyed on the attempt
 * identifier. No mutation (register, save draft, submit) is performed here.
 */
@Injectable({ providedIn: 'root' })
export class PracticalChallengesService {
  private readonly httpService = inject(HttpGenericService);
  private readonly attemptId = signal<string | undefined>(undefined);
  private readonly challengeId = signal<string | undefined>(undefined);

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
}
