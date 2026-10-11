import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable, catchError, map, throwError } from 'rxjs';

import { HttpGenericService } from '../../../../core/http/http-generic.service';
import { ApiResponse } from '../../../../core/models/api-response.model';
import type { BackendChallengePoolItem } from './backend-challenge-pool.dto';
import { ChallengePoolDataPort } from './challenge-pool-data.port';
import { backendChallengePoolToItems } from './challenge-pool-mapper';
import type { ChallengePoolItem, ChallengePoolType } from './challenge-pool.models';

/** Roadmap microservice route prefix under `environment.apiUrl`. */
const ROADMAP_API_PREFIX = '/roadmap';

/** Prefix of every gateway problem+json `type` (see the gateway contract skill). */
const PROBLEM_TYPE_PREFIX = 'https://tpi.utn.frc/errors/';

/**
 * Error thrown by the HTTP challenge-pool adapter when the Motor catalog cannot be read.
 * Mirrors `RoadmapApiError`: `code` is the suffix of the problem+json `type`.
 */
export class ChallengePoolApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(operation: string, status: number, code: string, message: string) {
    super(`Challenge pool ${operation} failed: ${message}`);
    this.name = 'ChallengePoolApiError';
    this.status = status;
    this.code = code;
  }
}

function problemBody(
  error: unknown,
): { type?: unknown; title?: unknown; detail?: unknown } | undefined {
  if (error instanceof HttpErrorResponse) {
    const body: unknown = error.error;
    if (typeof body === 'object' && body !== null) {
      return body;
    }
  }
  return undefined;
}

function toChallengePoolApiError(operation: string, error: unknown): ChallengePoolApiError {
  const status = error instanceof HttpErrorResponse ? error.status : 0;
  const body = problemBody(error);
  const rawType = typeof body?.type === 'string' ? body.type : '';
  const code = rawType.startsWith(PROBLEM_TYPE_PREFIX)
    ? rawType.slice(PROBLEM_TYPE_PREFIX.length)
    : rawType || 'unknown';
  const detail = typeof body?.detail === 'string' ? body.detail : undefined;
  const title = typeof body?.title === 'string' ? body.title : undefined;
  const message = detail ?? title ?? (error instanceof Error ? error.message : 'Unknown error');
  return new ChallengePoolApiError(operation, status, code, message);
}

/**
 * HTTP implementation of `ChallengePoolDataPort` against `tpi-roadmap` (HU-47). The Motor catalog
 * is read through `GET /courses/{courseId}/challenge-pool`, filtered by challenge modality.
 */
@Injectable()
export class HttpChallengePoolAdapter extends ChallengePoolDataPort {
  private readonly http = inject(HttpGenericService);

  override listChallengePool(
    courseCohortId: string,
    type: ChallengePoolType,
  ): Observable<ChallengePoolItem[]> {
    return this.http
      .get<ApiResponse<BackendChallengePoolItem[]>>(
        `${ROADMAP_API_PREFIX}/courses/${courseCohortId}/challenge-pool?type=${type}`,
      )
      .pipe(
        map((response: ApiResponse<BackendChallengePoolItem[]>) =>
          backendChallengePoolToItems(response),
        ),
        catchError((error: unknown) =>
          throwError(() => toChallengePoolApiError('listChallengePool', error)),
        ),
      );
  }
}
