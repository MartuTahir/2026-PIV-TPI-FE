import { HttpContext } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { Mock, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import {
  ManualCorrectionService,
  PENDING_BY_CONTENT_PATH,
  PENDING_CORRECTIONS_PATH,
  QUEUE_WITH_GRADED_PATH,
  acceptSuggestionEndpoint,
  correctionHistoryEndpoint,
  settleCorrectionEndpoint,
} from './manual-correction.service';

/**
 * Builds the service over a fake HTTP whose `post` answers a settled grade.
 * @returns the service and the `post` spy
 */
const serviceWithPost = (): { service: ManualCorrectionService; postSpy: Mock } => {
  const postSpy = vi
    .fn()
    .mockReturnValue(of({ correctionId: 'c-1', pointsObtained: 25, challengeGraded: false }));
  TestBed.configureTestingModule({
    providers: [
      ManualCorrectionService,
      { provide: HttpGenericService, useValue: { post: postSpy, resource: vi.fn() } },
    ],
  });
  return { service: TestBed.inject(ManualCorrectionService), postSpy };
};

describe('manual correction endpoints (HU36)', () => {
  it('reads the queue and the counts from the professor-only paths', () => {
    expect(PENDING_CORRECTIONS_PATH).toBe('/theoretical-challenge/corrections/pending');
    expect(PENDING_BY_CONTENT_PATH).toBe('/theoretical-challenge/corrections/pending/count');
  });

  it('reads the queue and the counts without the global toast: the page shows the failure', () => {
    const resource = vi.fn();
    TestBed.configureTestingModule({
      providers: [ManualCorrectionService, { provide: HttpGenericService, useValue: { resource } }],
    });
    TestBed.inject(ManualCorrectionService);

    const [queue, counts] = resource.mock.calls
      .slice(0, 2)
      .map(([request]) => (request as () => { url: string; context: HttpContext })());
    expect(queue.url).toBe(QUEUE_WITH_GRADED_PATH);
    expect(queue.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(counts.url).toBe(PENDING_BY_CONTENT_PATH);
    expect(counts.context.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('asks the queue with the graded answers, so each keeps its place after a reload (HU123)', () => {
    expect(QUEUE_WITH_GRADED_PATH).toBe(
      '/theoretical-challenge/corrections/pending?include_graded=true',
    );
  });

  it('settles an answer by its correctionId alone, with nothing about the student (HU56 CA2)', () => {
    expect(settleCorrectionEndpoint('5b1f0c2e')).toBe(
      '/theoretical-challenge/corrections/5b1f0c2e',
    );
  });

  it('accepts the suggestion of an answer by its correctionId alone (HU123)', () => {
    expect(acceptSuggestionEndpoint('5b1f0c2e')).toBe(
      '/theoretical-challenge/corrections/5b1f0c2e/accept-suggestion',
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

describe('ManualCorrectionService teacher feedback (HU123)', () => {
  it('sends the trimmed feedback along with the grade', () => {
    const { service, postSpy } = serviceWithPost();

    service.settle('c-1', 25, null, '  Muy bien explicado.  ').subscribe();

    expect(postSpy).toHaveBeenCalledWith(
      '/theoretical-challenge/corrections/c-1',
      { points: 25, teacherFeedback: 'Muy bien explicado.' },
      expect.anything(),
    );
  });

  it('sends the feedback together with the reason of a re-grade', () => {
    const { service, postSpy } = serviceWithPost();

    service.settle('c-1', 25, 'otro criterio', 'Revisá el punto 2.').subscribe();

    expect(postSpy).toHaveBeenCalledWith(
      '/theoretical-challenge/corrections/c-1',
      { points: 25, reason: 'otro criterio', teacherFeedback: 'Revisá el punto 2.' },
      expect.anything(),
    );
  });

  it('leaves out a blank feedback, so a re-grade keeps the previous one', () => {
    const { service, postSpy } = serviceWithPost();

    service.settle('c-1', 25, null, '   ').subscribe();

    expect(postSpy).toHaveBeenCalledWith(
      '/theoretical-challenge/corrections/c-1',
      { points: 25 },
      expect.anything(),
    );
  });
});

describe('ManualCorrectionService.acceptSuggestion (HU123)', () => {
  it('accepts the suggestion with the trimmed feedback', () => {
    const { service, postSpy } = serviceWithPost();
    let settled: unknown;

    service
      .acceptSuggestion('c-1', '  Bien, faltó un ejemplo.  ')
      .subscribe(res => (settled = res));

    expect(postSpy).toHaveBeenCalledWith(
      '/theoretical-challenge/corrections/c-1/accept-suggestion',
      { teacherFeedback: 'Bien, faltó un ejemplo.' },
      expect.anything(),
    );
    expect(settled).toEqual({ correctionId: 'c-1', pointsObtained: 25, challengeGraded: false });
  });

  it('accepts it with an empty body when there is no feedback: the student sees no text', () => {
    const { service, postSpy } = serviceWithPost();

    service.acceptSuggestion('c-1').subscribe();
    service.acceptSuggestion('c-1', '  ').subscribe();

    expect(postSpy).toHaveBeenNthCalledWith(
      1,
      '/theoretical-challenge/corrections/c-1/accept-suggestion',
      {},
      expect.anything(),
    );
    expect(postSpy).toHaveBeenNthCalledWith(
      2,
      '/theoretical-challenge/corrections/c-1/accept-suggestion',
      {},
      expect.anything(),
    );
  });

  it('keeps the global toast quiet when accepting fails: the page shows its own error', () => {
    const { service, postSpy } = serviceWithPost();

    service.acceptSuggestion('c-1').subscribe();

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

    expect(getSpy).toHaveBeenCalledWith(
      '/theoretical-challenge/corrections/c-1/history',
      expect.anything(),
    );
    // The history drawer shows a failed read in its own callout.
    const [, options] = getSpy.mock.calls[0] as [string, { context: HttpContext }];
    expect(options.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(result).toEqual(historyEntries);
  });
});
