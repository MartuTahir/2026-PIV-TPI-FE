import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { HttpGenericService } from '../../../core/http';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { ChallengeMarketplaceCopyService } from './challenge-marketplace-copy.service';

const copyEndpoint = '/api/engine-challenge/challenges/marketplace/challenge-1/copy';
const operationEndpoint = '/api/engine-challenge/challenges/copy-operations/op-1';
const IDEMPOTENCY_KEY = '0f9d3d70-0000-4000-8000-000000000001';

describe('ChallengeMarketplaceCopyService', () => {
  let service: ChallengeMarketplaceCopyService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        HttpGenericService,
        ChallengeMarketplaceCopyService,
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(ChallengeMarketplaceCopyService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('posts the copy with a snake_case body and the idempotency key header', () => {
    let body: unknown;
    service.requestCopy('challenge-1', 'sharing-1', IDEMPOTENCY_KEY).subscribe(response => {
      body = response;
    });

    const request = http.expectOne(copyEndpoint);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Idempotency-Key')).toBe(IDEMPOTENCY_KEY);
    expect(request.request.body).toEqual({ sharing_id: 'sharing-1' });
    request.flush({
      operation_id: 'op-1',
      challenge_id: 'draft-1',
      status: 'PENDING',
      source_challenge_id: 'challenge-1',
      source_version: 3,
      error_code: null,
    });

    expect(body).toEqual({
      operationId: 'op-1',
      challengeId: 'draft-1',
      status: 'PENDING',
      sourceChallengeId: 'challenge-1',
      sourceVersion: 3,
      errorCode: null,
    });
  });

  it('reads an operation by identity and maps the wire fields', () => {
    let operation: unknown;
    service.getOperation('op-1').subscribe(response => {
      operation = response;
    });

    http.expectOne(operationEndpoint).flush({
      operation_id: 'op-1',
      challenge_id: 'draft-1',
      status: 'FAILED',
      source_challenge_id: 'challenge-1',
      source_version: 3,
      error_code: 'THEORETICAL_COPY_ORIGIN_INVALID',
    });

    expect(operation).toEqual({
      operationId: 'op-1',
      challengeId: 'draft-1',
      status: 'FAILED',
      sourceChallengeId: 'challenge-1',
      sourceVersion: 3,
      errorCode: 'THEORETICAL_COPY_ORIGIN_INVALID',
    });
  });

  it('propagates problem+json errors with camelCase members', () => {
    let status = 0;
    let code = '';
    service.requestCopy('challenge-1', 'sharing-1', IDEMPOTENCY_KEY).subscribe({
      error: (error: { status: number; error: { code: string } }) => {
        status = error.status;
        code = error.error.code;
      },
    });

    const request: TestRequest = http.expectOne(copyEndpoint);
    request.flush(
      {
        type: 'about:blank',
        title: 'Conflict',
        status: 409,
        code: 'MARKETPLACE_COPY_KEY_CONFLICT',
      },
      { status: 409, statusText: 'Conflict' },
    );

    expect(status).toBe(409);
    expect(code).toBe('MARKETPLACE_COPY_KEY_CONFLICT');
  });
});
