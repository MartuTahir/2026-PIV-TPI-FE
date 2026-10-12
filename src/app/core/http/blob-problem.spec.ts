import { HttpErrorResponse } from '@angular/common/http';

import { firstValueFrom, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';

import { ApiError } from '../models/problem-details.model';
import { mapBlobProblem } from './blob-problem';

function blobError(body: string, status = 403): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: new Blob([body], { type: 'application/json' }) });
}

describe('mapBlobProblem', () => {
  it('turns a problem+json Blob into an ApiError with its slug', async () => {
    const body = JSON.stringify({
      type: 'https://api.utn.edu.ar/problems/access-denied',
      title: 'Forbidden',
      status: 403,
      detail: 'nope',
      request_id: 'req-1',
    });

    const error = await firstValueFrom(
      throwError(() => blobError(body)).pipe(mapBlobProblem),
    ).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).slug).toBe('access-denied');
    expect((error as ApiError).problem.requestId).toBe('req-1');
  });

  it('keeps the original error when the Blob is not a problem document', async () => {
    const original = blobError('<html>bad gateway</html>', 502);

    const error = await firstValueFrom(throwError(() => original).pipe(mapBlobProblem)).catch(
      (e: unknown) => e,
    );

    expect(error).toBe(original);
  });

  it('rethrows non-HTTP errors untouched', async () => {
    const original = new Error('boom');

    const error = await firstValueFrom(throwError(() => original).pipe(mapBlobProblem)).catch(
      (e: unknown) => e,
    );

    expect(error).toBe(original);
  });
});
