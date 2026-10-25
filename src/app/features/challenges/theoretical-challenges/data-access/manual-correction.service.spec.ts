import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import {
  ManualCorrectionService,
  PENDING_BY_CONTENT_PATH,
  PENDING_CORRECTIONS_PATH,
  correctionHistoryEndpoint,
  settleCorrectionEndpoint,
} from './manual-correction.service';

describe('manual correction endpoints (HU36)', () => {
  it('reads the queue and the counts from the professor-only paths', () => {
    expect(PENDING_CORRECTIONS_PATH).toBe('/theoretical-challenge/corrections/pending');
    expect(PENDING_BY_CONTENT_PATH).toBe('/theoretical-challenge/corrections/pending/count');
  });

  it('settles an answer by its correctionId alone, with nothing about the student (HU56 CA2)', () => {
    expect(settleCorrectionEndpoint('5b1f0c2e')).toBe(
      '/theoretical-challenge/corrections/5b1f0c2e',
    );
  });

  it('builds the history endpoint for a given correctionId (HU34)', () => {
    expect(correctionHistoryEndpoint('5b1f0c2e')).toBe(
      '/theoretical-challenge/corrections/5b1f0c2e/history',
    );
  });
});

describe('ManualCorrectionService.settle (HU34)', () => {
  it('posts only points when reason is omitted', () => {
    const postSpy = vi
      .fn()
      .mockReturnValue(of({ correctionId: 'c-1', pointsObtained: 80, challengeGraded: false }));
    const mockHttp = { post: postSpy, resource: vi.fn() };

    TestBed.configureTestingModule({
      providers: [ManualCorrectionService, { provide: HttpGenericService, useValue: mockHttp }],
    });

    const service = TestBed.inject(ManualCorrectionService);
    service.settle('c-1', 80).subscribe();

    expect(postSpy).toHaveBeenCalledWith(
      '/theoretical-challenge/corrections/c-1',
      { points: 80 },
      expect.anything(),
    );
  });

  it('posts points and trimmed reason when modifying an already settled grade', () => {
    const postSpy = vi
      .fn()
      .mockReturnValue(of({ correctionId: 'c-1', pointsObtained: 75, challengeGraded: true }));
    const mockHttp = { post: postSpy, resource: vi.fn() };

    TestBed.configureTestingModule({
      providers: [ManualCorrectionService, { provide: HttpGenericService, useValue: mockHttp }],
    });

    const service = TestBed.inject(ManualCorrectionService);
    service.settle('c-1', 75, '   se contempló el punto 3   ').subscribe();

    expect(postSpy).toHaveBeenCalledWith(
      '/theoretical-challenge/corrections/c-1',
      { points: 75, reason: 'se contempló el punto 3' },
      expect.anything(),
    );
  });

  it('keeps the global toast quiet on a failed grade: the page shows its own error', () => {
    const postSpy = vi
      .fn()
      .mockReturnValue(of({ correctionId: 'c-1', pointsObtained: 80, challengeGraded: false }));
    TestBed.configureTestingModule({
      providers: [
        ManualCorrectionService,
        { provide: HttpGenericService, useValue: { post: postSpy, resource: vi.fn() } },
      ],
    });

    TestBed.inject(ManualCorrectionService).settle('c-1', 80).subscribe();

    const options = postSpy.mock.calls[0][2] as
      { context: import('@angular/common/http').HttpContext } | undefined;
    expect(options?.context.get(SKIP_ERROR_TOAST)).toBe(true);
  });
});

describe('ManualCorrectionService.history (HU34)', () => {
  it('requests the history endpoint via GET', () => {
    const historyEntries = [
      {
        correctionId: 'c-1',
        previousScore: null,
        newScore: 60,
        reason: null,
        professorId: 'prof-1',
        createdAt: '2026-10-04T12:00:00Z',
      },
    ];
    const getSpy = vi.fn().mockReturnValue(of(historyEntries));
    const mockHttp = { get: getSpy, post: vi.fn(), resource: vi.fn() };

    TestBed.configureTestingModule({
      providers: [ManualCorrectionService, { provide: HttpGenericService, useValue: mockHttp }],
    });

    const service = TestBed.inject(ManualCorrectionService);
    let result: unknown;
    service.history('c-1').subscribe(res => (result = res));

    expect(getSpy).toHaveBeenCalledWith('/theoretical-challenge/corrections/c-1/history');
    expect(result).toEqual(historyEntries);
  });
});
