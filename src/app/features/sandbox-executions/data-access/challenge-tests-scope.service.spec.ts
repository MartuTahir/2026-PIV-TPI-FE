import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { ChallengeTestsScopeService } from './challenge-tests-scope.service';

describe('ChallengeTestsScopeService', () => {
  let service: ChallengeTestsScopeService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ChallengeTestsScopeService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('derives the tests scope from the repository of the practical challenge', async () => {
    const result = firstValueFrom(service.scopeOf('c-1'));

    const req = http.expectOne('/api/practical-challenge/challenges/c-1');
    expect(req.request.method).toBe('GET');
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    req.flush({ id: 'c-1', repositoryUrl: 'https://github.com/utn-frc/ejercicio-1.git' });

    expect(await result).toEqual({ testsRepo: 'utn-frc/ejercicio-1', testsPath: 'tests' });
  });

  it('answers null when the challenge has no GitHub repository yet', async () => {
    const result = firstValueFrom(service.scopeOf('c-1'));

    http
      .expectOne('/api/practical-challenge/challenges/c-1')
      .flush({ id: 'c-1', repositoryUrl: '' });

    expect(await result).toBeNull();
  });

  it('lets the error through so the summary can offer a retry', async () => {
    const result = firstValueFrom(service.scopeOf('c-1'));

    http
      .expectOne('/api/practical-challenge/challenges/c-1')
      .flush(null, { status: 500, statusText: 'Server Error' });

    await expect(result).rejects.toBeDefined();
  });
});
