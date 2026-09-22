import { TestBed } from '@angular/core/testing';

import { Observable, of, throwError } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';

import { AttemptDetail, AttemptStatus } from './practical-challenges.models';
import {
  // DRAFT OFF: backend dropped draft. Restore on Git integration.
  // attemptDraftEndpoint,
  attemptEndpoint,
  attemptsEndpoint,
  challengeEndpoint,
  PracticalChallengesService,
} from './practical-challenges.service';

describe('PracticalChallengesService', () => {
  const mockAttempt: AttemptDetail = {
    id: 'intento-1',
    practicalChallengeId: 'desafio-1',
    challengeTitle: 'Desafío práctico',
    statement: 'Consigna',
    challengeRepositoryUrl: 'https://example.com/challenge',
    challengeVersionCommitSha: 'abc123',
    attemptRepositoryUrl: 'https://example.com/attempt',
    // DRAFT OFF: backend dropped draft. Restore on Git integration.
    // draftCode: null,
    status: AttemptStatus.Started,
    creationDatetime: '2026-09-21T00:00:00Z',
  };

  const notFound = (): Error => ({ status: 404 }) as unknown as Error;

  interface HttpResourceStub {
    hasValue: () => boolean;
    value: () => undefined;
    isLoading: () => boolean;
    error: () => undefined;
    reload: () => void;
  }

  const attemptOnce = (): Observable<unknown> => of(mockAttempt);

  const notFoundOnce = (): Observable<never> => throwError((): Error => notFound());

  const conflictOnce = (): Observable<never> =>
    throwError((): { status: number } => ({ status: 409 }));

  const serverErrorOnce = (): Observable<never> =>
    throwError((): { status: number } => ({ status: 500 }));

  const resourceFns: (() => string | undefined)[] = [];
  let getFns: (() => Observable<unknown>)[] = [];
  let postFns: (() => Observable<unknown>)[] = [];
  let postCalls: { endpoint: string; body: unknown }[] = [];
  // DRAFT OFF: backend dropped draft. Restore on Git integration.
  // let putCalls: { endpoint: string; body: unknown }[] = [];

  const httpStub = {
    resource: (urlOrRequestFn: () => string | undefined): HttpResourceStub => {
      resourceFns.push(urlOrRequestFn);
      return {
        hasValue: (): boolean => false,
        value: (): undefined => undefined,
        isLoading: (): boolean => false,
        error: (): undefined => undefined,
        reload: (): void => undefined,
      };
    },
    get: (_endpoint: string): Observable<unknown> => {
      const fn = getFns.shift();
      return fn ? fn() : of(mockAttempt);
    },
    post: (endpoint: string, body: unknown): Observable<unknown> => {
      postCalls.push({ endpoint, body });
      const fn = postFns.shift();
      return fn ? fn() : of({});
    },
    // DRAFT OFF: backend dropped draft. Restore on Git integration.
    // put: (endpoint: string, body: unknown): Observable<unknown> => {
    //   putCalls.push({ endpoint, body });
    //   return of(mockAttempt);
    // },
  };

  beforeEach(() => {
    resourceFns.length = 0;
    getFns = [];
    postFns = [];
    postCalls = [];
    // DRAFT OFF: backend dropped draft. Restore on Git integration.
    // putCalls = [];
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpStub }],
    });
  });

  it('builds the attempt and challenge endpoints', () => {
    expect(attemptsEndpoint()).toBe('/practical-challenge/attempts');
    expect(attemptEndpoint('intento-1')).toBe('/practical-challenge/attempts/intento-1');
    expect(challengeEndpoint('desafio-1')).toBe('/practical-challenge/challenges/desafio-1');
    // DRAFT OFF: backend dropped draft. Restore on Git integration.
    // expect(attemptDraftEndpoint('intento-1')).toBe('/practical-challenge/attempts/intento-1/draft');
  });

  it('disables both resources until identifiers are selected', () => {
    const service = TestBed.inject(PracticalChallengesService);

    expect(resourceFns[0]()).toBeUndefined();
    expect(resourceFns[1]()).toBeUndefined();

    service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });

    expect(resourceFns[0]()).toBe('/practical-challenge/attempts/intento-1');
    expect(resourceFns[1]()).toBe('/practical-challenge/challenges/desafio-1');
  });

  it('resolves the context with a single GET when the attempt already exists', () => {
    getFns = [attemptOnce];
    const service = TestBed.inject(PracticalChallengesService);

    let resolved: AttemptDetail | undefined;
    service
      .ensureContext({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' })
      .subscribe(detail => {
        resolved = detail;
      });

    expect(resolved).toBe(mockAttempt);
    expect(postCalls.length).toBe(0);
  });

  it('registers the context when the GET returns 404 and then retrieves it', () => {
    getFns = [notFoundOnce, attemptOnce];
    const service = TestBed.inject(PracticalChallengesService);

    let resolved: AttemptDetail | undefined;
    service
      .ensureContext({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' })
      .subscribe(detail => {
        resolved = detail;
      });

    expect(resolved).toBe(mockAttempt);
    expect(postCalls.length).toBe(1);
    expect(postCalls[0].endpoint).toBe('/practical-challenge/attempts');
    const body = JSON.parse(String(postCalls[0].body)) as Record<string, string>;
    expect(body).toEqual({
      attemptId: 'intento-1',
      practicalChallengeId: 'desafio-1',
      studentId: 'alumno-1',
    });
  });

  it('treats a 409 duplicate registration as an already-registered context', () => {
    getFns = [notFoundOnce, attemptOnce];
    postFns = [conflictOnce];
    const service = TestBed.inject(PracticalChallengesService);

    let resolved: AttemptDetail | undefined;
    let failed = false;
    service
      .ensureContext({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' })
      .subscribe({
        next: detail => {
          resolved = detail;
        },
        error: () => {
          failed = true;
        },
      });

    expect(resolved).toBe(mockAttempt);
    expect(failed).toBe(false);
  });

  it('deduplicates repeated or concurrent notices for the same attempt', () => {
    getFns = [notFoundOnce, attemptOnce];
    const service = TestBed.inject(PracticalChallengesService);
    const context = { intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' };

    const results: unknown[] = [];
    service.ensureContext(context).subscribe(detail => results.push(detail));
    service.ensureContext(context).subscribe(detail => results.push(detail));

    expect(postCalls.length).toBe(1);
    expect(getFns.length).toBe(0);
    expect(results.length).toBe(2);
    expect(results.every(result => result === mockAttempt)).toBe(true);
  });

  it('rethrows errors that are not a missing attempt', () => {
    getFns = [serverErrorOnce];
    const service = TestBed.inject(PracticalChallengesService);

    let failed = false;
    service
      .ensureContext({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' })
      .subscribe({
        error: () => {
          failed = true;
        },
      });

    expect(failed).toBe(true);
    expect(postCalls.length).toBe(0);
  });

  // DRAFT OFF: backend dropped draft. Restore on Git integration.
  // it('persists the draft with PUT and returns the updated attempt', () => {
  //   const service = TestBed.inject(PracticalChallengesService);
  //
  //   let updated: AttemptDetail | undefined;
  //   service.saveDraft('intento-1', 'class Main {}').subscribe(detail => {
  //     updated = detail;
  //   });
  //
  //   expect(putCalls.length).toBe(1);
  //   expect(putCalls[0].endpoint).toBe('/practical-challenge/attempts/intento-1/draft');
  //   expect(putCalls[0].body).toEqual({ content: 'class Main {}' });
  //   expect(updated).toBe(mockAttempt);
  // });
});
