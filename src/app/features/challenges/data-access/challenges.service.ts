import { HttpParams, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import {
  Challenge,
  ChallengeQueryFilters,
  ChallengeResponse,
  ChallengeStatus,
  ChallengeVersion,
  CreateChallengeRequest,
  StartAttemptRequest,
  StartAttemptResponse,
  UpdateChallengeRequest,
  UpdateChallengeStatusRequest,
} from '../types/challenge-response';

/**
 * Data-access service for the Challenges feature (Tema 03 - Motor de Desafíos).
 * Connects to the backend via HttpGenericService using `/engine-challenge/challenges`.
 */
@Injectable({ providedIn: 'root' })
export class ChallengesService {
  private readonly httpService = inject(HttpGenericService);
  private readonly endpoint = '/engine-challenge/challenges';

  /**
   * Reactive query for the paginated challenges list using Angular 22's native httpResource.
   */
  readonly items = this.httpService.resource<ChallengeResponse>(() => this.endpoint);

  /**
   * Creates a reactive httpResource ref that re-fetches whenever signals in filtersFn change.
   *
   * @param filtersFn Optional callback returning active signal-based filters.
   */
  getChallengesResource(
    filtersFn?: () => ChallengeQueryFilters | undefined,
  ): HttpResourceRef<ChallengeResponse | undefined> {
    return this.httpService.resource<ChallengeResponse>(() => {
      const filters = filtersFn ? filtersFn() : undefined;
      const params = this.buildHttpParams(filters);
      return {
        url: this.endpoint,
        params,
      };
    });
  }

  /**
   * Imperative GET request returning an Observable with query parameters.
   *
   * @param filters Optional pagination and search filters (page, size, status, type, difficulty, includeArchived).
   */
  getOwnChallenges(filters?: ChallengeQueryFilters): Observable<ChallengeResponse> {
    const params = this.buildHttpParams(filters);
    return this.httpService.get<ChallengeResponse>(this.endpoint, { params });
  }

  /**
   * Retrieves a single challenge by its UUID.
   *
   * @param id The challenge UUID.
   */
  getChallengeById(id: string): Observable<Challenge> {
    return this.httpService.get<Challenge>(`${this.endpoint}/${id}`);
  }

  /** Reactive form of the existing challenge lookup, including direct history links. */
  getChallengeResource(idFn: () => string | undefined): HttpResourceRef<Challenge | undefined> {
    return this.httpService.resource<Challenge>(() => {
      const id = idFn();
      return id ? `${this.endpoint}/${id}` : undefined;
    });
  }

  /**
   * Retrieves the versions history of a challenge.
   *
   * @param id The challenge UUID.
   */
  getChallengeVersions(id: string): Observable<ChallengeVersion[]> {
    return this.httpService.get<ChallengeVersion[]>(`${this.endpoint}/${id}/versiones`);
  }

  /**
   * Creates a reactive httpResource ref for the versions history of a challenge.
   *
   * @param idFn Signal getter returning the challenge UUID.
   */
  getChallengeVersionsResource(
    idFn: () => string | undefined,
  ): HttpResourceRef<ChallengeVersion[] | undefined> {
    return this.httpService.resource<ChallengeVersion[]>(() => {
      const id = idFn();
      if (!id) {
        return undefined;
      }
      return `${this.endpoint}/${id}/versiones`;
    });
  }

  /**
   * Creates a new challenge.
   *
   * @param payload Challenge creation payload.
   */
  createChallenge(payload: CreateChallengeRequest): Observable<Challenge> {
    return this.httpService.post<Challenge>(this.endpoint, payload);
  }

  /** Motor provisions the workspace before returning the opened attempt. */
  startAttempt(
    challengeId: string,
    payload: StartAttemptRequest,
  ): Observable<StartAttemptResponse> {
    return this.httpService.post<StartAttemptResponse>(
      `${this.endpoint}/${challengeId}/intentos`,
      payload,
    );
  }

  /**
   * Updates an existing challenge definition (PUT /api/engine-challenge/challenges/{id}).
   *
   * @param id The challenge UUID.
   * @param payload Challenge update payload.
   */
  updateChallenge(id: string, payload: UpdateChallengeRequest): Observable<Challenge> {
    return this.httpService.put<Challenge>(`${this.endpoint}/${id}`, payload);
  }

  /**
   * Deletes a challenge by its UUID.
   *
   * @param id The challenge UUID.
   */
  deleteChallenge(id: string): Observable<void> {
    return this.httpService.delete<void>(`${this.endpoint}/${id}`);
  }

  /**
   * Updates the status of a challenge (e.g. ARCHIVED, PUBLISHED, DRAFT).
   * Calls PATCH /engine-challenge/challenges/{id}/estado.
   *
   * @param id The challenge UUID.
   * @param status The new status (e.g. 'ARCHIVED').
   */
  updateChallengeStatus(id: string, status: ChallengeStatus): Observable<Challenge> {
    const payload: UpdateChallengeStatusRequest = { status };
    return this.httpService.patch<Challenge>(`${this.endpoint}/${id}/estado`, payload);
  }

  /**
   * Serializes filter options into Angular HttpParams.
   */
  private buildHttpParams(filters?: ChallengeQueryFilters): HttpParams {
    let params = new HttpParams();
    if (!filters) {
      return params;
    }

    if (filters.page !== undefined) {
      params = params.set('page', filters.page);
    }
    if (filters.size !== undefined) {
      params = params.set('size', filters.size);
    }
    if (filters.status && filters.status !== 'ALL') {
      params = params.set('status', filters.status);
    }
    if (filters.type && filters.type !== 'ALL') {
      params = params.set('type', filters.type);
    }
    if (filters.difficulty && filters.difficulty !== 'ALL') {
      params = params.set('difficulty', filters.difficulty);
    }
    if (filters.includeArchived !== undefined) {
      params = params.set('includeArchived', filters.includeArchived);
    }

    return params;
  }
}
