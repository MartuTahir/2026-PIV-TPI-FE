import { TestBed } from '@angular/core/testing';

import { HttpGenericService } from '../../../../core/http';

import {
  attemptEndpoint,
  challengeEndpoint,
  PracticalChallengesService,
  workspaceFilesEndpoint,
} from './practical-challenges.service';

describe('PracticalChallengesService', () => {
  interface HttpResourceStub {
    hasValue: () => boolean;
    value: () => undefined;
    isLoading: () => boolean;
    error: () => undefined;
    reload: () => void;
  }

  const resourceCallbacks: (() => string | undefined)[] = [];
  const resourceStubs: HttpResourceStub[] = [];

  const httpStub = {
    resource: (urlOrRequestFn: () => string | undefined): HttpResourceStub => {
      resourceCallbacks.push(urlOrRequestFn);
      const stub: HttpResourceStub = {
        hasValue: (): boolean => false,
        value: (): undefined => undefined,
        isLoading: (): boolean => false,
        error: (): undefined => undefined,
        reload: (): void => undefined,
      };
      resourceStubs.push(stub);
      return stub;
    },
    get: (): unknown => undefined,
    post: (): unknown => undefined,
    put: (): unknown => undefined,
  };

  beforeEach(() => {
    resourceCallbacks.length = 0;
    resourceStubs.length = 0;
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpStub }],
    });
  });

  it('builds the attempt, challenge and workspace files endpoints', () => {
    expect(attemptEndpoint('intento-1')).toBe('/v1/practical-challenges/attempts/intento-1');
    expect(challengeEndpoint('desafio-1')).toBe('/v1/practical-challenges/challenges/desafio-1');
    expect(workspaceFilesEndpoint('intento-1')).toBe(
      '/v1/practical-challenges/attempts/intento-1/workspace/files',
    );
  });

  it('disables all resources until identifiers are selected', () => {
    const service = TestBed.inject(PracticalChallengesService);

    expect(resourceCallbacks[0]()).toBeUndefined();
    expect(resourceCallbacks[1]()).toBeUndefined();
    expect(resourceCallbacks[2]()).toBeUndefined();

    service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });

    expect(resourceCallbacks[0]()).toBe('/v1/practical-challenges/attempts/intento-1');
    expect(resourceCallbacks[1]()).toBe('/v1/practical-challenges/challenges/desafio-1');
  });

  it('keeps the workspace files disabled until the attempt context is loaded', () => {
    const service = TestBed.inject(PracticalChallengesService);
    service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });

    expect(resourceCallbacks[2]()).toBeUndefined();
  });

  it('enables the workspace files once the attempt context has a value', () => {
    const service = TestBed.inject(PracticalChallengesService);
    service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });

    resourceStubs[0].hasValue = (): boolean => true;

    expect(resourceCallbacks[2]()).toBe(
      '/v1/practical-challenges/attempts/intento-1/workspace/files',
    );
  });

  it('exposes the attempt resource whose value is the loaded context', () => {
    const service = TestBed.inject(PracticalChallengesService);

    expect(service.attempt).toBeDefined();
    expect(service.challenge).toBeDefined();
    expect(service.files).toBeDefined();
  });
});
