import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ApiResponse } from '../../../../core/models/api-response.model';
import { BackendChallengePoolItem } from './backend-challenge-pool.dto';
import { ChallengePoolApiError, HttpChallengePoolAdapter } from './http-challenge-pool.adapter';

describe('HttpChallengePoolAdapter', () => {
  let adapter: HttpChallengePoolAdapter;
  let httpTesting: HttpTestingController;

  const COURSE_ID = 'course-uuid-123';

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), HttpChallengePoolAdapter],
    });
    adapter = TestBed.inject(HttpChallengePoolAdapter);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function endpoint(type: string): string {
    return `/api/roadmap/courses/${COURSE_ID}/challenge-pool?type=${type}`;
  }

  it('reads the challenges of a modality and maps them to front models', () => {
    const envelope: ApiResponse<BackendChallengePoolItem[]> = {
      success: true,
      data: [
        {
          challengeId: 'ch-1',
          type: 'PRACTICAL',
          title: 'Práctica de punteros',
          difficulty: 'MEDIUM',
          authorId: 'a-1',
        },
      ],
      timestamp: '2026-10-11T00:00:00Z',
    };

    let result: unknown;
    adapter.listChallengePool(COURSE_ID, 'PRACTICAL').subscribe(items => (result = items));

    const req = httpTesting.expectOne(endpoint('PRACTICAL'));
    expect(req.request.method).toBe('GET');
    req.flush(envelope);

    expect(result).toEqual([
      {
        challengeId: 'ch-1',
        type: 'PRACTICAL',
        title: 'Práctica de punteros',
        difficulty: 'MEDIUM',
        authorId: 'a-1',
      },
    ]);
  });

  it('filters each modality with its own type query', () => {
    adapter.listChallengePool(COURSE_ID, 'THEORETICAL').subscribe();

    const req = httpTesting.expectOne(endpoint('THEORETICAL'));
    req.flush({ success: true, data: [], timestamp: '2026-10-11T00:00:00Z' });
  });

  it('reports a failure as a ChallengePoolApiError with its status and code', () => {
    let error: unknown;
    adapter
      .listChallengePool(COURSE_ID, 'PRACTICAL')
      .subscribe({ error: (err: unknown) => (error = err) });

    const req = httpTesting.expectOne(endpoint('PRACTICAL'));
    req.flush(
      { type: 'https://tpi.utn.frc/errors/motor.unavailable', title: 'Motor unavailable' },
      { status: 503, statusText: 'Service Unavailable' },
    );

    expect(error).toBeInstanceOf(ChallengePoolApiError);
    expect((error as ChallengePoolApiError).status).toBe(503);
    expect((error as ChallengePoolApiError).code).toBe('motor.unavailable');
  });
});
