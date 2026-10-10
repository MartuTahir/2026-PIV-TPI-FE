import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';

import { ComposedContent } from './content-catalog.models';
import { ContentCatalogService } from './content-catalog.service';
import { ManualCorrectionService } from './manual-correction.service';
import { AttemptResult, DraftSaved, StudentContent } from './student-attempt.models';
import { StudentAttemptService } from './student-attempt.service';
import { parseBackendError, TheoryItem } from './theory-bank.models';
import { TheoryBankService } from './theory-bank.service';

/**
 * The theoretical-challenge service speaks snake_case on the wire
 * (`snake-case-wire-angular`). These specs run the real interceptor: the
 * flushed bodies are what the backend sends, with keys taken from its DTOs
 * (`@JsonProperty`), and the subscriptions read the camelCase models.
 */
describe('theoretical-challenge wire contract (snake_case)', () => {
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it.each(['item_id', 'updated_at', 'version_number'] as const)(
    'sends the bank sort value %s unchanged through the interceptor',
    async field => {
      const bank = TestBed.inject(TheoryBankService);
      bank.sortBy({ field, direction: 'desc' });
      TestBed.tick();
      controller
        .expectOne(
          req =>
            req.url === '/api/theoretical-challenge/items' &&
            req.params.get('sort') === field + ',desc',
        )
        .flush({ content: [], page: 0, size: 10, total_elements: 0, total_pages: 0 });
      await TestBed.inject(ApplicationRef).whenStable();
      expect(bank.items.value()?.content).toEqual([]);
    },
  );

  it('reads the ContentPageResponse listing through httpResource as camelCase', async () => {
    const catalog = TestBed.inject(ContentCatalogService);
    TestBed.tick();

    controller.expectOne('/api/theoretical-challenge/contents?page=0&size=20').flush({
      items: [
        {
          content_id: 'c-1',
          total_points: 100,
          correction: 'DEFERRED',
          item_count: 3,
          created_at: '2026-10-04T12:00:00Z',
          grade_scale: 10,
        },
      ],
      page: 0,
      size: 20,
      total_elements: 1,
      total_pages: 1,
    });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(catalog.page.value()).toEqual({
      items: [
        {
          contentId: 'c-1',
          totalPoints: 100,
          correction: 'DEFERRED',
          itemCount: 3,
          createdAt: '2026-10-04T12:00:00Z',
          gradeScale: 10,
        },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
  });

  it('HU82: reads due_soon of the queue and next_due_at of the counts as camelCase', async () => {
    const corrections = TestBed.inject(ManualCorrectionService);
    TestBed.tick();

    controller.expectOne('/api/theoretical-challenge/corrections/pending').flush([
      {
        correction_id: 'corr-1',
        content_id: 'c-1',
        statement: 'Explique la herencia',
        instructions: null,
        rubric: null,
        points: 25,
        answer: 'texto',
        grade_scale: 100,
        due_soon: true,
      },
    ]);
    controller
      .expectOne('/api/theoretical-challenge/corrections/pending/count')
      .flush([{ content_id: 'c-1', pending: 1, next_due_at: '2026-10-12T17:00:00Z' }]);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(corrections.pending.value()?.[0].dueSoon).toBe(true);
    expect(corrections.pendingByContent.value()).toEqual([
      { contentId: 'c-1', pending: 1, nextDueAt: '2026-10-12T17:00:00Z' },
    ]);
  });

  it('composes a content in snake_case and reads ComposedContentResponse as camelCase', () => {
    let composed: ComposedContent | undefined;
    TestBed.inject(ContentCatalogService)
      .compose('9f1c', [{ itemVersionId: 7, order: 1, points: 100 }], 10)
      .subscribe(content => (composed = content));

    const req = controller.expectOne(
      r => r.method === 'POST' && r.url === '/api/theoretical-challenge/contents',
    );
    expect(req.request.body).toEqual({
      challenge_id: '9f1c',
      items: [{ item_version_id: 7, order: 1, points: 100 }],
      grade_scale: 10,
    });
    req.flush({
      content_id: 'c-1',
      total_points: 100,
      correction: 'IMMEDIATE',
      grade_scale: 10,
    });

    expect(composed).toEqual({
      contentId: 'c-1',
      totalPoints: 100,
      correction: 'IMMEDIATE',
      gradeScale: 10,
    });
  });

  it('reads StudentContentResponse, its questions and its draft as camelCase', () => {
    let view: StudentContent | undefined;
    TestBed.inject(StudentAttemptService)
      .view('a-1')
      .subscribe(content => (view = content));

    controller.expectOne('/api/theoretical-challenge/attempts/a-1/student-view').flush({
      content_id: 'c-1',
      grade_scale: 100,
      questions: [
        {
          item_version_id: 7,
          statement: '¿2 + 2?',
          type: 'MULTIPLE_CHOICE',
          points: 100,
          payload: { options: ['3', '4'], multiple_answers: true },
        },
      ],
      draft: {
        answers: [{ item_version_id: 7, response: { selected_indexes: [1] } }],
        saved_at: '2026-10-04T12:00:00Z',
      },
    });

    expect(view?.contentId).toBe('c-1');
    expect(view?.gradeScale).toBe(100);
    expect(view?.questions[0].itemVersionId).toBe(7);
    expect(view?.questions[0].payload).toEqual({ options: ['3', '4'], multipleAnswers: true });
    expect(view?.draft?.savedAt).toBe('2026-10-04T12:00:00Z');
    expect(view?.draft?.answers[0]).toEqual({
      itemVersionId: 7,
      response: { selectedIndexes: [1] },
    });
  });

  it('saves the draft in snake_case, free JSON answers included, and reads saved_at', () => {
    let saved: DraftSaved | undefined;
    TestBed.inject(StudentAttemptService)
      .saveDraft('a-1', [{ itemVersionId: 7, response: { selectedIndexes: [1] } }])
      .subscribe(result => (saved = result));

    const req = controller.expectOne(
      r => r.method === 'PUT' && r.url === '/api/theoretical-challenge/attempts/a-1/draft',
    );
    // Draft answers are stored and graded in snake_case.
    expect(req.request.body).toEqual({
      answers: [{ item_version_id: 7, response: { selected_indexes: [1] } }],
    });
    req.flush({ saved_at: '2026-10-04T12:00:00Z' });

    expect(saved).toEqual({ savedAt: '2026-10-04T12:00:00Z' });
  });

  it('reads AttemptResultResponse and its items as camelCase', () => {
    let result: AttemptResult | undefined;
    TestBed.inject(StudentAttemptService)
      .submit('a-1')
      .subscribe(attempt => (result = attempt));

    controller.expectOne('/api/theoretical-challenge/attempts/a-1/submit').flush({
      attempt_id: 'a-1',
      status: 'GRADED',
      submitted: true,
      correction: 'IMMEDIATE',
      grade: 75,
      submitted_at: '2026-10-04T12:05:00Z',
      items: [{ item_version_id: 7, points_obtained: 75, points_possible: 100 }],
      grade_scale: 100,
    });

    expect(result).toEqual({
      attemptId: 'a-1',
      status: 'GRADED',
      submitted: true,
      correction: 'IMMEDIATE',
      grade: 75,
      submittedAt: '2026-10-04T12:05:00Z',
      items: [{ itemVersionId: 7, pointsObtained: 75, pointsPossible: 100 }],
      gradeScale: 100,
    });
  });

  it('creates a bank question in snake_case and reads ItemResponseDto as camelCase', () => {
    let item: TheoryItem | undefined;
    TestBed.inject(TheoryBankService)
      .createItem({
        statement: '¿2 + 2?',
        type: 'MULTIPLE_CHOICE',
        payload: { options: ['3', '4'], optionIds: ['o-1', 'o-2'] },
        criterion: { correctIndex: 1 },
      })
      .subscribe(created => (item = created));

    const req = controller.expectOne(
      r => r.method === 'POST' && r.url === '/api/theoretical-challenge/items',
    );
    // The canonical field is `type`; the payload and criterion are stored and graded in snake_case.
    expect(req.request.body).toEqual({
      statement: '¿2 + 2?',
      type: 'MULTIPLE_CHOICE',
      payload: { options: ['3', '4'], option_ids: ['o-1', 'o-2'] },
      criterion: { correct_index: 1 },
    });
    req.flush({
      item_id: 3,
      item_version_id: 7,
      version_number: 1,
      statement: '¿2 + 2?',
      type: 'MULTIPLE_CHOICE',
      payload: { options: ['3', '4'], option_ids: ['o-1', 'o-2'] },
      criterion: { correct_index: 1 },
      author_id: 'prof-1',
      total_versions: 1,
      created_at: '2026-10-04T12:00:00Z',
    });

    expect(item).toEqual({
      itemId: 3,
      itemVersionId: 7,
      versionNumber: 1,
      statement: '¿2 + 2?',
      type: 'MULTIPLE_CHOICE',
      payload: { options: ['3', '4'], optionIds: ['o-1', 'o-2'] },
      criterion: { correctIndex: 1 },
      authorId: 'prof-1',
      totalVersions: 1,
      createdAt: '2026-10-04T12:00:00Z',
    });
  });

  it('keeps reading the ErrorApi message once the error body goes through the interceptor', () => {
    let error: HttpErrorResponse | undefined;
    TestBed.inject(StudentAttemptService)
      .result('a-1')
      .subscribe({ error: (e: HttpErrorResponse) => (error = e) });

    controller.expectOne('/api/theoretical-challenge/attempts/a-1/result').flush(
      {
        timestamp: '2026-10-04T12:00:00Z',
        status: 404,
        error: 'Not Found',
        message: 'El intento no existe',
      },
      { status: 404, statusText: 'Not Found' },
    );

    expect(error?.status).toBe(404);
    expect((error?.error as { message?: string }).message).toBe('El intento no existe');
  });

  // The interceptor converts keys, not text: the field names inside `message`
  // are matched by hand, so these pin the exact text the backend builds.
  it('reads the HU49 422 by the snake_case field names FullScoreRule writes', () => {
    let error: unknown;
    TestBed.inject(ContentCatalogService)
      .compose('9f1c', [{ itemVersionId: 7, order: 1, points: 90 }])
      .subscribe({ error: (e: unknown) => (error = e) });

    controller.expectOne('/api/theoretical-challenge/contents').flush(
      {
        status: 422,
        error: 'Unprocessable Entity',
        message: 'points: content.points.total_mismatch; sum: 90.00',
      },
      { status: 422, statusText: 'Unprocessable Entity' },
    );

    const { fieldErrors } = parseBackendError(error);
    expect(fieldErrors['points']).toBe('content.points.total_mismatch');
    expect(fieldErrors['sum']).toBe('90.00');
  });

  it('marks the bank form field the validator names in snake_case', () => {
    let error: unknown;
    TestBed.inject(TheoryBankService)
      .createItem({
        statement: '¿2 + 2?',
        type: 'MULTIPLE_CHOICE',
        payload: { options: ['3', '4'], optionIds: ['o-1', 'o-2'] },
      })
      .subscribe({ error: (e: unknown) => (error = e) });

    controller.expectOne('/api/theoretical-challenge/items').flush(
      {
        status: 400,
        error: 'Bad Request',
        message: 'criterion.correct_index: item.criterion.multiple_choice.correct_index_required',
      },
      { status: 400, statusText: 'Bad Request' },
    );

    const { fieldErrors } = parseBackendError(error);
    expect(Object.keys(fieldErrors)).toEqual(['criterion.correct_index']);
    expect(fieldErrors['criterion.correct_index']).toBe('Debe marcar la opción correcta');
  });
});
