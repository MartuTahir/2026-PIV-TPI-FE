import { Injectable, inject, signal } from '@angular/core';

import { HttpGenericService } from '../../../../core/http';

import {
  AttemptDetail,
  AttemptOpenContext,
  PracticalChallengeDetail,
  WorkspaceFileDto,
} from './practical-challenges.models';

/**
 * API path of the practical-challenge microservice. `HttpGenericService`
 * prefixes it with `environment.apiUrl` (`/api`), and the dev proxy / gateway
 * routes it to the service.
 */
export const PRACTICAL_CHALLENGE_API_PATH = '/v1/practical-challenges';

/**
 * Builds the endpoint that retrieves an attempt context by attempt id.
 * @param intentoId attempt identifier
 * @returns the attempt endpoint
 */
export const attemptEndpoint = (intentoId: string): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/attempts/${intentoId}`;

/**
 * Builds the endpoint that retrieves the editor files of an attempt Git
 * workspace, projected to the editor root only.
 * @param intentoId attempt identifier
 * @returns the workspace files endpoint
 */
export const workspaceFilesEndpoint = (intentoId: string): string =>
  `${attemptEndpoint(intentoId)}/workspace/files`;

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
 * Reads are declarative `httpResource` queries: the attempt context, the
 * challenge resource and the editor files of the attempt Git workspace. The
 * attempt is created upstream (Tema 03) and this service only retrieves it.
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
   * Editor files of the attempt Git workspace. Enabled only once the attempt
   * context has been loaded, so a missing attempt never triggers a workspace
   * read.
   */
  readonly files = this.httpService.resource<WorkspaceFileDto[]>(() => {
    if (!this.attempt.hasValue()) {
      return undefined;
    }
    const intentoId = this.attemptId();
    return intentoId ? workspaceFilesEndpoint(intentoId) : undefined;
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
   * Reloads the resources, used by the transient-error retry action.
   */
  reload(): void {
    this.attempt.reload();
    this.challenge.reload();
    this.files.reload();
  }
}
