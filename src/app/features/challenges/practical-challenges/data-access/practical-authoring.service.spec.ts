import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';

import { vi } from 'vitest';

import {
  SKIP_ERROR_TOAST,
  SKIP_SERVICE_UNAVAILABLE_RETRY,
} from '../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';

import {
  PRACTICAL_AUTHORING_IDEMPOTENCY_HEADER,
  PracticalAuthoringError,
  PracticalAuthoringService,
  newPracticalAuthoringIdempotencyKey,
  practicalAuthoringDecisionEndpoint,
  practicalAuthoringOperationEndpoint,
  practicalAuthoringOperationsEndpoint,
  practicalAuthoringProposalEndpoint,
  toPracticalAuthoringError,
} from './practical-authoring.service';
import {
  isPracticalAuthoringOperationActive,
  isPracticalAuthoringOperationTerminal,
} from './practical-authoring.models';

/** Lets the resource take the flushed answer: httpResource settles asynchronously. */
const settled = (): Promise<void> => TestBed.inject(ApplicationRef).whenStable();

const operationWire = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  operation_id: 'operation-1',
  challenge_id: 'challenge-1',
  status: 'PENDING_DISPATCH',
  base_revision: 'abc123',
  snapshot_sha256: 'snapshot-1',
  proposal_id: null,
  created_at: '2026-10-23T10:00:00Z',
  updated_at: '2026-10-23T10:00:00Z',
  expires_at: '2026-10-23T10:10:00Z',
  error_code: null,
  ...overrides,
});

const proposalWire = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  proposal_id: 'proposal-1',
  operation_id: 'operation-1',
  challenge_id: 'challenge-1',
  status: 'PENDING_REVIEW',
  base_revision: 'abc123',
  snapshot_sha256: 'snapshot-1',
  summary: 'Agrega validaciones.',
  operations: [
    {
      operation: 'MODIFY',
      path: 'src/main/a_B.java',
      before_sha256: 'before-1',
      after_content: 'línea con acentos\r\nsegunda línea',
    },
  ],
  created_at: '2026-10-23T10:00:00Z',
  updated_at: '2026-10-23T10:00:00Z',
  expires_at: '2026-10-30T10:00:00Z',
  decided_at: null,
  ...overrides,
});

describe('PracticalAuthoringService', () => {
  let service: PracticalAuthoringService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(PracticalAuthoringService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('builds the authoring endpoints without duplicating the API base', () => {
    expect(practicalAuthoringOperationsEndpoint('challenge-1')).toBe(
      '/practical-challenge/challenges/challenge-1/authoring/operations',
    );
    expect(practicalAuthoringOperationEndpoint('challenge-1', 'operation 1')).toBe(
      '/practical-challenge/challenges/challenge-1/authoring/operations/operation%201',
    );
    expect(practicalAuthoringProposalEndpoint('challenge-1', 'proposal-1')).toBe(
      '/practical-challenge/challenges/challenge-1/authoring/proposals/proposal-1',
    );
    expect(practicalAuthoringDecisionEndpoint('challenge-1', 'proposal-1')).toBe(
      '/practical-challenge/challenges/challenge-1/authoring/proposals/proposal-1/decision',
    );
  });

  it('creates an operation with snake_case body and the Idempotency-Key header', async () => {
    const pending = firstValueFrom(
      service.createOperation({
        challengeId: 'challenge-1',
        instruction: 'Agregá validación de rango.',
        baseRevision: 'abc123',
        idempotencyKey: 'intent-1',
      }),
    );

    const request = http.expectOne(
      '/api/practical-challenge/challenges/challenge-1/authoring/operations',
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get(PRACTICAL_AUTHORING_IDEMPOTENCY_HEADER)).toBe('intent-1');
    expect(request.request.body).toEqual({
      instruction: 'Agregá validación de rango.',
      base_revision: 'abc123',
    });

    request.flush(operationWire(), { status: 202, statusText: 'Accepted' });

    expect(await pending).toEqual({
      operationId: 'operation-1',
      challengeId: 'challenge-1',
      status: 'PENDING_DISPATCH',
      baseRevision: 'abc123',
      snapshotSha256: 'snapshot-1',
      proposalId: null,
      createdAt: '2026-10-23T10:00:00Z',
      updatedAt: '2026-10-23T10:00:00Z',
      expiresAt: '2026-10-23T10:10:00Z',
      errorCode: null,
    });
  });

  it('reads a replayed 200 answer as camelCase and keeps the same request key', async () => {
    const pending = firstValueFrom(
      service.createOperation({
        challengeId: 'challenge-1',
        instruction: 'Agregá validación de rango.',
        baseRevision: 'abc123',
        idempotencyKey: 'intent-1',
      }),
    );

    const request = http.expectOne(
      '/api/practical-challenge/challenges/challenge-1/authoring/operations',
    );
    expect(request.request.headers.get(PRACTICAL_AUTHORING_IDEMPOTENCY_HEADER)).toBe('intent-1');
    request.flush(operationWire({ status: 'GENERATING' }), { status: 200, statusText: 'OK' });

    expect((await pending).status).toBe('GENERATING');
  });

  it('maps a reused idempotency key to the safe backend code without retrying', async () => {
    const pending = firstValueFrom(
      service.createOperation({
        challengeId: 'challenge-1',
        instruction: 'Otra instrucción.',
        baseRevision: 'abc123',
        idempotencyKey: 'intent-1',
      }),
    );

    http.expectOne('/api/practical-challenge/challenges/challenge-1/authoring/operations').flush(
      {
        status: 422,
        code: 'idempotency_key_reused',
        detail: 'The idempotency key was already used with a different payload',
      },
      { status: 422, statusText: 'Unprocessable Entity' },
    );

    const error = await pending.catch((failure: unknown) => failure);
    expect(error).toBeInstanceOf(PracticalAuthoringError);
    expect((error as PracticalAuthoringError).status).toBe(422);
    expect((error as PracticalAuthoringError).code).toBe('idempotency_key_reused');
    http.expectNone('/api/practical-challenge/challenges/challenge-1/authoring/operations');
  });

  it('keeps Retry-After from a throttled read for the caller', async () => {
    const pending = firstValueFrom(
      service.decideProposal({
        challengeId: 'challenge-1',
        proposalId: 'proposal-1',
        decision: 'ACCEPT',
        acceptedPaths: ['src/main/a_B.java'],
      }),
    );

    http
      .expectOne(
        '/api/practical-challenge/challenges/challenge-1/authoring/proposals/proposal-1/decision',
      )
      .flush(
        { status: 429, code: 'invalid_authoring_request' },
        { status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '7' } },
      );

    const error = await pending.catch((failure: unknown) => failure);
    expect((error as PracticalAuthoringError).retryAfter).toBe('7');
  });

  it('opts the decision out of the automatic 503 retry and leaves creation retryable', async () => {
    const decisionPending = firstValueFrom(
      service.decideProposal({
        challengeId: 'challenge-1',
        proposalId: 'proposal-1',
        decision: 'REJECT',
        acceptedPaths: [],
      }),
    );
    const decision = http.expectOne(
      '/api/practical-challenge/challenges/challenge-1/authoring/proposals/proposal-1/decision',
    );
    expect(decision.request.context.get(SKIP_SERVICE_UNAVAILABLE_RETRY)).toBe(true);
    expect(decision.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    decision.flush(proposalWire({ status: 'REJECTED', operations: [] }));
    await decisionPending;

    const createPending = firstValueFrom(
      service.createOperation({
        challengeId: 'challenge-1',
        instruction: 'Agregá una validación.',
        baseRevision: 'abc123',
        idempotencyKey: 'intent-1',
      }),
    );
    const create = http.expectOne(
      '/api/practical-challenge/challenges/challenge-1/authoring/operations',
    );
    expect(create.request.context.get(SKIP_SERVICE_UNAVAILABLE_RETRY)).toBe(false);
    expect(create.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    create.flush(operationWire());
    await createPending;
  });

  it('decides an ACCEPT with the explicit path subset and keeps path/content bytes intact', async () => {
    const pending = firstValueFrom(
      service.decideProposal({
        challengeId: 'challenge-1',
        proposalId: 'proposal-1',
        decision: 'ACCEPT',
        acceptedPaths: ['src/main/a_B.java'],
      }),
    );

    const request = http.expectOne(
      '/api/practical-challenge/challenges/challenge-1/authoring/proposals/proposal-1/decision',
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      decision: 'ACCEPT',
      accepted_paths: ['src/main/a_B.java'],
    });

    request.flush(proposalWire({ status: 'ACCEPTED', decided_at: '2026-10-23T10:05:00Z' }));

    const decided = await pending;
    expect(decided.status).toBe('ACCEPTED');
    expect(decided.decidedAt).toBe('2026-10-23T10:05:00Z');
    expect(decided.operations).toEqual([
      {
        operation: 'MODIFY',
        path: 'src/main/a_B.java',
        beforeSha256: 'before-1',
        afterContent: 'línea con acentos\r\nsegunda línea',
      },
    ]);
  });

  it('decides a REJECT with an empty selection and reads the empty operations list', async () => {
    const pending = firstValueFrom(
      service.decideProposal({
        challengeId: 'challenge-1',
        proposalId: 'proposal-1',
        decision: 'REJECT',
        acceptedPaths: [],
      }),
    );

    const request = http.expectOne(
      '/api/practical-challenge/challenges/challenge-1/authoring/proposals/proposal-1/decision',
    );
    expect(request.request.body).toEqual({ decision: 'REJECT', accepted_paths: [] });
    request.flush(proposalWire({ status: 'REJECTED', operations: [] }));

    expect((await pending).operations).toEqual([]);
  });

  it('does not retry a decision whose response is lost', async () => {
    const pending = firstValueFrom(
      service.decideProposal({
        challengeId: 'challenge-1',
        proposalId: 'proposal-1',
        decision: 'ACCEPT',
        acceptedPaths: ['src/main/a_B.java'],
      }),
    );

    http
      .expectOne(
        '/api/practical-challenge/challenges/challenge-1/authoring/proposals/proposal-1/decision',
      )
      .error(new ProgressEvent('error'));

    const error = await pending.catch((failure: unknown) => failure);
    expect(error).toBeInstanceOf(PracticalAuthoringError);
    http.expectNone(
      '/api/practical-challenge/challenges/challenge-1/authoring/proposals/proposal-1/decision',
    );
  });

  it('keeps the proposal resource disabled until a challenge and proposal are selected', async () => {
    TestBed.tick();
    http.expectNone(() => true);

    service.selectProposal('challenge-1', 'proposal-1');
    TestBed.tick();

    const request = http.expectOne(
      '/api/practical-challenge/challenges/challenge-1/authoring/proposals/proposal-1',
    );
    expect(request.request.method).toBe('GET');
    request.flush(proposalWire());
    await settled();

    expect(service.proposal.hasValue()).toBe(true);
    expect(service.proposal.value()?.proposalId).toBe('proposal-1');
    expect(service.proposal.value()?.operations[0].path).toBe('src/main/a_B.java');
    expect(service.proposal.value()?.operations[0].afterContent).toBe(
      'línea con acentos\r\nsegunda línea',
    );
  });

  it('keeps the cached proposal value while a reload is in flight', async () => {
    const url = '/api/practical-challenge/challenges/challenge-1/authoring/proposals/proposal-1';
    service.selectProposal('challenge-1', 'proposal-1');
    TestBed.tick();
    http.expectOne(url).flush(proposalWire());
    await settled();
    const cached = service.proposal.value();
    expect(cached?.status).toBe('PENDING_REVIEW');

    service.reloadProposal();
    TestBed.tick();

    expect(service.proposal.isLoading()).toBe(true);
    expect(service.proposal.hasValue()).toBe(true);
    expect(service.proposal.value()).toBe(cached);

    http
      .expectOne(url)
      .flush(proposalWire({ status: 'ACCEPTED', decided_at: '2026-10-23T10:05:00Z' }));
    await settled();

    expect(service.proposal.isLoading()).toBe(false);
    expect(service.proposal.value()?.status).toBe('ACCEPTED');
  });

  it('keeps the cached proposal error while a reload is in flight', async () => {
    const url = '/api/practical-challenge/challenges/challenge-1/authoring/proposals/proposal-1';
    service.selectProposal('challenge-1', 'proposal-1');
    TestBed.tick();
    http
      .expectOne(url)
      .flush(
        { status: 503, code: 'course_authoring_policy_unavailable' },
        { status: 503, statusText: 'Service Unavailable' },
      );
    await settled();
    const cachedError = service.proposal.error();
    expect(cachedError).toBeTruthy();
    expect(service.proposal.hasValue()).toBe(false);

    service.reloadProposal();
    TestBed.tick();

    expect(service.proposal.isLoading()).toBe(true);
    expect(service.proposal.error()).toBe(cachedError);
    expect(service.proposal.hasValue()).toBe(false);

    http.expectOne(url).flush(proposalWire());
    await settled();

    expect(service.proposal.isLoading()).toBe(false);
    expect(service.proposal.error()).toBeUndefined();
    expect(service.proposal.value()?.status).toBe('PENDING_REVIEW');
  });

  it('maps a stale proposal GET to the safe code with the real interceptor', async () => {
    service.selectProposal('challenge-1', 'proposal-1');
    TestBed.tick();

    http
      .expectOne('/api/practical-challenge/challenges/challenge-1/authoring/proposals/proposal-1')
      .flush(
        { status: 409, code: 'stale_authoring_proposal' },
        { status: 409, statusText: 'Conflict' },
      );
    await settled();

    const error = toPracticalAuthoringError(service.proposal.error(), 'GET proposal');
    expect(error.status).toBe(409);
    expect(error.code).toBe('stale_authoring_proposal');
  });

  it('exposes active and terminal operation guards', () => {
    expect(isPracticalAuthoringOperationActive('PENDING_DISPATCH')).toBe(true);
    expect(isPracticalAuthoringOperationActive('ACCEPTED')).toBe(true);
    expect(isPracticalAuthoringOperationActive('GENERATING')).toBe(true);
    expect(isPracticalAuthoringOperationActive('READY')).toBe(false);
    expect(isPracticalAuthoringOperationTerminal('READY')).toBe(true);
    expect(isPracticalAuthoringOperationTerminal('FAILED')).toBe(true);
    expect(isPracticalAuthoringOperationTerminal('EXPIRED')).toBe(true);
    expect(isPracticalAuthoringOperationTerminal('CANCELLED')).toBe(true);
  });

  it('generates a UUID for a new intent', () => {
    expect(newPracticalAuthoringIdempotencyKey()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });

  it('generates a UUIDv4 from getRandomValues when randomUUID is unavailable', () => {
    vi.stubGlobal('crypto', {
      getRandomValues: (array: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> =>
        array.fill(0x2a),
    });
    try {
      expect(newPracticalAuthoringIdempotencyKey()).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
