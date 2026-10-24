import { beforeEach, describe, expect, it } from 'vitest';

import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { Observable, firstValueFrom, of, throwError } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../../core/http';
import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';

import {
  AssessmentPairingError,
  AssessmentPairingService,
  pairingCodesEndpoint,
  sessionStatusEndpoint,
} from './assessment-pairing.service';
import { WriteHttpResponseError } from './write-http-error';

/**
 * Error branches of the pairing service that the wire spec does not exercise: the endpoint
 * builders, the "no read while there is no attempt" guard, a partial code body, and the mapping
 * of raw rejections (network, gateway problem, broken 2xx body, non-HTTP) into feature errors.
 * The happy path, the 429 and the empty body are covered by `assessment-pairing.wire.spec.ts`.
 */
describe('AssessmentPairingService error branches', () => {
  interface CapturedRequest {
    path: string;
    body: unknown;
    options?: RequestOptions;
  }

  let postResult$: Observable<unknown>;
  let lastPost: CapturedRequest | undefined;
  const resourceCallbacks: (() => string | undefined)[] = [];

  const httpStub = {
    post: (path: string, body: unknown, options?: RequestOptions): Observable<unknown> => {
      lastPost = { path, body, options };
      return postResult$;
    },
    resource: (urlOrRequestFn: () => string | undefined): { reload: () => void } => {
      resourceCallbacks.push(urlOrRequestFn);
      return { reload: (): void => undefined };
    },
  };

  beforeEach(() => {
    postResult$ = of(undefined);
    lastPost = undefined;
    resourceCallbacks.length = 0;
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpStub }],
    });
  });

  const rejectionOf = async (source: Observable<unknown>): Promise<unknown> =>
    firstValueFrom(source).catch((caught: unknown) => caught);

  it('builds the pairing endpoints and escapes the attempt id', () => {
    expect(pairingCodesEndpoint('a/b')).toBe(
      '/practical-challenge/assessment/attempts/a%2Fb/pairing-codes',
    );
    expect(sessionStatusEndpoint('a/b')).toBe(
      '/practical-challenge/assessment/attempts/a%2Fb/session-status',
    );
  });

  it('does not read the session status while the attempt id is undefined', () => {
    const service = TestBed.inject(AssessmentPairingService);

    service.sessionStatusResource(() => undefined);

    expect(resourceCallbacks[0]?.()).toBeUndefined();
  });

  it('reports a partial pairing code as a broken response', async () => {
    const service = TestBed.inject(AssessmentPairingService);
    // The code and its expiry arrived, but the launch link the page needs did not.
    postResult$ = of({ code: '7KQ2-M9XP', expiresAt: '2026-10-07T12:05:00Z' });

    const error = await rejectionOf(service.requestCode('attempt-1'));

    expect(error).toBeInstanceOf(WriteHttpResponseError);
    expect((error as WriteHttpResponseError).reason).toBe('empty-body');
    expect(lastPost).toEqual({
      path: pairingCodesEndpoint('attempt-1'),
      body: {},
      options: undefined,
    });
  });

  it('asks for the microVM answer with the runtime parameter and keeps the container one as is', async () => {
    const service = TestBed.inject(AssessmentPairingService);
    postResult$ = of({
      code: '7KQ2-M9XP',
      expiresAt: '2026-10-07T12:05:00Z',
      launchUri: 'tpi-assessment-vm://pair?code=7KQ2-M9XP',
    });

    await firstValueFrom(service.requestCode('attempt-1', 'vm'));
    expect(lastPost?.path).toBe(`${pairingCodesEndpoint('attempt-1')}?runtime=vm`);

    await firstValueFrom(service.requestCode('attempt-1'));
    expect(lastPost?.path).toBe(pairingCodesEndpoint('attempt-1'));
  });

  it('maps a raw network HttpErrorResponse to a status-0 pairing error', async () => {
    const service = TestBed.inject(AssessmentPairingService);
    postResult$ = throwError(
      () => new HttpErrorResponse({ status: 0, statusText: 'Unknown Error' }),
    );

    const error = await rejectionOf(service.requestCode('attempt-1'));

    expect(error).toBeInstanceOf(AssessmentPairingError);
    expect((error as AssessmentPairingError).name).toBe('AssessmentPairingError');
    expect((error as AssessmentPairingError).status).toBe(0);
  });

  it('maps the problem details of a rejected write request', async () => {
    const service = TestBed.inject(AssessmentPairingService);
    const problem: ProblemDetails = {
      type: 'https://tpi.utn.frc/errors/access-denied',
      title: 'Forbidden',
      status: 403,
      detail: 'No access',
      instance: '/assessment/attempts/attempt-1/pairing-codes',
      requestId: 'req-1',
    };
    postResult$ = throwError(() => new ApiError(problem, 'access-denied'));

    const error = await rejectionOf(service.requestCode('attempt-1'));

    expect(error).toBeInstanceOf(AssessmentPairingError);
    expect((error as AssessmentPairingError).status).toBe(403);
    expect((error as AssessmentPairingError).type).toBe('https://tpi.utn.frc/errors/access-denied');
  });

  it('turns a 2xx response with a broken body into invalid-json', async () => {
    const service = TestBed.inject(AssessmentPairingService);
    postResult$ = throwError(() => new HttpErrorResponse({ status: 200, error: null }));

    const error = await rejectionOf(service.requestCode('attempt-1'));

    expect(error).toBeInstanceOf(WriteHttpResponseError);
    expect((error as WriteHttpResponseError).reason).toBe('invalid-json');
  });

  it('maps a non-HTTP rejection to a status-0 pairing error', async () => {
    const service = TestBed.inject(AssessmentPairingService);
    postResult$ = throwError(() => new Error('boom'));

    const error = await rejectionOf(service.requestCode('attempt-1'));

    expect(error).toBeInstanceOf(AssessmentPairingError);
    expect((error as AssessmentPairingError).status).toBe(0);
  });
});
