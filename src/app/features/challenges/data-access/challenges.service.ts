import { HttpParams, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject, type ResourceRef } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, expand, reduce } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../core/http';
import { inlineErrors } from './challenge-error-message';
import {
  Challenge,
  ChallengeCatalog,
  ChallengeQueryFilters,
  ChallengeResponse,
  ChallengeStatus,
  ChallengeVersion,
  CreateChallengeRequest,
  StartAttemptRequest,
  StartAttemptResponse,
  UpdateChallengeRequest,
  ChallengeOpening,
  ChallengeOpeningMode,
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
   * Creates a reactive resource that re-fetches whenever signals in filtersFn change.
   * A 100-item request is aggregated across server pages for the teacher title search.
   *
   * @param filtersFn Optional callback returning active signal-based filters.
   */
  getChallengesResource(
    filtersFn?: () => ChallengeQueryFilters | undefined,
  ): ResourceRef<ChallengeResponse | undefined> {
    return rxResource<ChallengeResponse, ChallengeQueryFilters>({
      params: () => filtersFn?.() ?? {},
      stream: ({ params }) =>
        params.size === 100 && !params.search
          ? this.getAllOwnChallenges(params)
          : this.getOwnChallenges(params),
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

  /** Loads every server page for the title-only teacher catalog search. */
  private getAllOwnChallenges(filters: ChallengeQueryFilters): Observable<ChallengeResponse> {
    const firstPageFilters = { ...filters, page: 0, size: 100, search: undefined };
    return this.getOwnChallenges(firstPageFilters).pipe(
      expand(response =>
        response.page + 1 < response.totalPages
          ? this.getOwnChallenges({ ...firstPageFilters, page: response.page + 1 })
          : EMPTY,
      ),
      reduce(
        (allPages, response) => ({
          ...response,
          content: [...allPages.content, ...response.content],
          page: 0,
          size: 100,
        }),
        { content: [], page: 0, size: 100, totalElements: 0, totalPages: 0 } as ChallengeResponse,
      ),
    );
  }

  /**
   * Reactive identity and lifecycle lookup for a single challenge.
   * Academic content (title, instructions, material) must be read from the
   * version history or the list, never from this endpoint.
   */
  getChallengeResource(
    idFn: () => string | undefined,
  ): HttpResourceRef<ChallengeCatalog | undefined> {
    return this.httpService.resource<ChallengeCatalog>(() => {
      const id = idFn();
      return id ? `${this.endpoint}/${id}` : undefined;
    });
  }

  /**
   * Reads the opening date of a challenge, which the catalog lookup does not carry. The edit sends
   * it back (a PUT replaces it), so the edit page waits for it.
   *
   * @param idFn Resolves the challenge UUID, or undefined while there is none.
   */
  getChallengeOpeningResource(
    idFn: () => string | undefined,
  ): HttpResourceRef<ChallengeOpening | undefined> {
    return this.httpService.resource<ChallengeOpening>(() => {
      const id = idFn();
      return id ? { url: `${this.endpoint}/${id}/opening`, context: inlineErrors() } : undefined;
    });
  }

  /**
   * Retrieves the versions history of a challenge.
   *
   * @param id The challenge UUID.
   * @param options Optional request options, e.g. silencing the global toast for a lookup
   *   whose failure the caller already absorbs.
   */
  getChallengeVersions(id: string, options?: RequestOptions): Observable<ChallengeVersion[]> {
    return this.httpService.get<ChallengeVersion[]>(`${this.endpoint}/${id}/versiones`, options);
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
   * @param options Optional request options, e.g. silencing the global toast when the form shows
   *   the failure itself.
   */
  createChallenge(
    payload: CreateChallengeRequest,
    options?: RequestOptions,
  ): Observable<Challenge> {
    return this.httpService.post<Challenge>(this.endpoint, payload, options);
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
   * @param options Optional request options, e.g. silencing the global toast when the form shows
   *   the failure itself.
   */
  updateChallenge(
    id: string,
    payload: UpdateChallengeRequest,
    options?: RequestOptions,
  ): Observable<Challenge> {
    return this.httpService.put<Challenge>(`${this.endpoint}/${id}`, payload, options);
  }

  /**
   * Updates the status of a challenge (e.g. ARCHIVED, PUBLISHED, DRAFT).
   * Calls PATCH /engine-challenge/challenges/{id}/estado.
   *
   * @param id The challenge UUID.
   * @param status The new status (e.g. 'ARCHIVED').
   * @param opening When publishing a challenge with a future opening date: `NOW` opens it right
   *   away (the engine default), `SCHEDULED` keeps it closed until that date.
   */
  updateChallengeStatus(
    id: string,
    status: ChallengeStatus,
    opening?: ChallengeOpeningMode,
  ): Observable<Challenge> {
    const payload: UpdateChallengeStatusRequest = opening ? { status, opening } : { status };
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
    const search = filters.search?.trim();
    if (search) {
      params = params.set('search', search);
    }
    if (filters.mandatoryOnly) {
      params = params.set('mandatoryOnly', true);
    }
    if (filters.hasContent !== undefined) {
      params = params.set('hasContent', filters.hasContent);
    }

    return params;
  }
}
