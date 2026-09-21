import { TestBed } from '@angular/core/testing';

import { HttpGenericService } from '../../../../core/http';

import {
  attemptEndpoint,
  challengeEndpoint,
  PracticalChallengesService,
} from './practical-challenges.service';

describe('PracticalChallengesService', () => {
  const resourceFns: Array<() => string | undefined> = [];
  const httpStub = {
    resource: (urlOrRequestFn: () => string | undefined) => {
      resourceFns.push(urlOrRequestFn);
      return {
        hasValue: () => false,
        value: () => undefined,
        isLoading: () => false,
        error: () => undefined,
        reload: () => undefined,
      };
    },
  };

  beforeEach(() => {
    resourceFns.length = 0;
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpStub }],
    });
  });

  it('builds the attempt and challenge endpoints', () => {
    expect(attemptEndpoint('intento-1')).toBe('/practical-challenge/attempts/intento-1');
    expect(challengeEndpoint('desafio-1')).toBe('/practical-challenge/challenges/desafio-1');
  });

  it('disables both resources until identifiers are selected', () => {
    const service = TestBed.inject(PracticalChallengesService);

    expect(resourceFns[0]()).toBeUndefined();
    expect(resourceFns[1]()).toBeUndefined();

    service.select({ intentoId: 'intento-1', desafioId: 'desafio-1', alumnoId: 'alumno-1' });

    expect(resourceFns[0]()).toBe('/practical-challenge/attempts/intento-1');
    expect(resourceFns[1]()).toBe('/practical-challenge/challenges/desafio-1');
  });
});
