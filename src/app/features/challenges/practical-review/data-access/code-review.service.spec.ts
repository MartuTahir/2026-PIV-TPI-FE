import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';

import { CodeReviewService } from './code-review.service';

const BASE = '/api/practical-challenge/assessment/attempts/a1/code-reviews';
const REGRADES = '/api/practical-challenge/assessment/attempts/a1/regrades';
const GRADES = '/api/practical-challenge/assessment/attempts/a1/grade-adjustments';

/** Wire shape: snake_case, as the backend answers it. */
const WIRE_REVIEW = {
  review_id: 'r1',
  submission_sha: 'b'.repeat(40),
  reviewer_id: 'teacher-1',
  state: 'DRAFT',
  summary: null,
  created_at: '2026-10-20T10:00:00Z',
  updated_at: '2026-10-20T10:05:00Z',
  published_at: null,
  comments: [
    {
      comment_id: 'c1',
      path: 'src/Calculator.java',
      start_line: 10,
      end_line: 10,
      body: 'Falta el punto y coma.',
      suggestion: 'return total;',
      created_at: '2026-10-20T10:00:00Z',
      updated_at: '2026-10-20T10:00:00Z',
    },
  ],
};

describe('CodeReviewService', () => {
  let http: HttpTestingController;
  let service: CodeReviewService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideFakeI18n(),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(CodeReviewService);
  });

  afterEach(() => http.verify({ ignoreCancelled: true }));

  it('reads the published rounds and the draft in camelCase, and reads again on reload', async () => {
    const resource = TestBed.runInInjectionContext(() => service.review(() => 'a1'));
    TestBed.tick();
    http.expectOne(BASE).flush({ published: [], draft: WIRE_REVIEW });
    await TestBed.inject(ApplicationRef).whenStable();

    const draft = resource.value()?.draft;
    expect(draft).toMatchObject({ reviewId: 'r1', submissionSha: 'b'.repeat(40) });
    expect(draft?.comments[0]).toMatchObject({
      commentId: 'c1',
      startLine: 10,
      endLine: 10,
      suggestion: 'return total;',
    });

    resource.reload();
    TestBed.tick();
    http.expectOne(BASE).flush({ published: [WIRE_REVIEW], draft: null });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(resource.value()?.draft).toBeNull();
    expect(resource.value()?.published[0]?.reviewId).toBe('r1');
  });

  it('reads the student projection in camelCase from the student route, without the toast', async () => {
    const resource = TestBed.runInInjectionContext(() => service.studentReview(() => 'a1'));
    TestBed.tick();

    const request = http.expectOne('/api/practical-challenge/attempts/a1/code-reviews');
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({
      published: [
        {
          summary: 'Bien.',
          published_at: '2026-10-20T12:00:00Z',
          comments: [
            {
              comment_id: 'c1',
              path: 'src/Calculator.java',
              start_line: 10,
              end_line: 11,
              body: 'Falta el punto y coma.',
              suggestion: null,
            },
          ],
        },
      ],
    });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(resource.value()?.published[0]?.publishedAt).toBe('2026-10-20T12:00:00Z');
    expect(resource.value()?.published[0]?.comments[0]?.startLine).toBe(10);
  });

  it('keeps the student without comments when the read fails', async () => {
    const resource = TestBed.runInInjectionContext(() => service.studentReview(() => 'a1'));
    TestBed.tick();

    http
      .expectOne('/api/practical-challenge/attempts/a1/code-reviews')
      .flush(null, { status: 404, statusText: 'Not Found' });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(resource.hasValue()).toBe(false);
    expect(resource.error()).toBeTruthy();
  });

  it('does not read the student route without an attempt', () => {
    TestBed.runInInjectionContext(() => service.studentReview(() => undefined));
    TestBed.tick();

    http.expectNone('/api/practical-challenge/attempts/a1/code-reviews');
  });

  it('reads the re-corrections in camelCase, without the toast', async () => {
    const resource = TestBed.runInInjectionContext(() => service.regrades(() => 'a1'));
    TestBed.tick();

    const request = http.expectOne(`${REGRADES}`);
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({
      regrades: [
        {
          regrade_id: 'g1',
          attempt_id: 'a1',
          code_review_id: 'r1',
          status: 'COMPLETED',
          quality: '72.50',
          regrade_snapshot_sha: 'c'.repeat(40),
          completed_at: '2026-10-20T10:05:00Z',
        },
      ],
    });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(resource.value()?.regrades[0]?.codeReviewId).toBe('r1');
    expect(resource.value()?.regrades[0]?.regradeSnapshotSha).toBe('c'.repeat(40));
  });

  it('asks for a re-correction of a published round with snake_case and no toast', () => {
    let regrade: unknown;
    service.requestRegrade('a1', 'r1').subscribe(value => (regrade = value));

    const request = http.expectOne(REGRADES);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ code_review_id: 'r1' });
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({ regrade_id: 'g1', status: 'PENDING' }, { status: 202, statusText: 'Accepted' });

    expect(regrade).toMatchObject({ regradeId: 'g1', status: 'PENDING' });
  });

  it('maps the refusal of a re-correction to a conflict of that action', () => {
    let error: unknown;
    service.requestRegrade('a1', 'r1').subscribe({ error: (value: unknown) => (error = value) });

    http.expectOne(REGRADES).flush(null, { status: 409, statusText: 'Conflict' });

    expect(error).toEqual({ action: 'regrade', kind: 'conflict', fields: [] });
  });

  it('reads the grade revisions in camelCase, without the toast', async () => {
    const resource = TestBed.runInInjectionContext(() => service.gradeAdjustments(() => 'a1'));
    TestBed.tick();

    const request = http.expectOne(GRADES);
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({
      attempt_id: 'a1',
      current_revision: 2,
      current_quality: 80,
      adjustments: [
        {
          adjustment_id: 'j1',
          grade_revision: 2,
          previous_quality: null,
          quality: 80,
          delivery_status: 'HELD',
        },
      ],
    });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(resource.value()?.currentRevision).toBe(2);
    expect(resource.value()?.adjustments[0]?.deliveryStatus).toBe('HELD');
  });

  it('confirms a grade once, with snake_case, the round and no toast', () => {
    let adjustment: unknown;
    service
      .adjustGrade('a1', { quality: 80, reason: 'Compila.', codeReviewId: 'r1' })
      .subscribe(value => (adjustment = value));

    const request = http.expectOne(GRADES);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ quality: 80, reason: 'Compila.', code_review_id: 'r1' });
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush(
      { adjustment_id: 'j1', grade_revision: 2 },
      { status: 201, statusText: 'Created' },
    );

    expect(adjustment).toMatchObject({ adjustmentId: 'j1', gradeRevision: 2 });
    http.expectNone(GRADES);
  });

  it('does not repeat a grade that failed: it reports the failure of that action once', () => {
    let error: unknown;
    service
      .adjustGrade('a1', { quality: 80, reason: 'Compila.', codeReviewId: null })
      .subscribe({ error: (value: unknown) => (error = value) });

    http.expectOne(GRADES).flush(null, { status: 0, statusText: 'Unknown Error' });

    expect(error).toEqual({ action: 'adjust', kind: 'failed', fields: [] });
    http.expectNone(GRADES);
  });

  it('lists the invalid fields of a refused grade', () => {
    let error: unknown;
    service
      .adjustGrade('a1', { quality: 80, reason: '', codeReviewId: null })
      .subscribe({ error: (value: unknown) => (error = value) });

    http
      .expectOne(GRADES)
      .flush(
        { errors: [{ field: 'reason', code: 'VALIDATION_REQUIRED' }] },
        { status: 400, statusText: 'Bad Request' },
      );

    expect(error).toEqual({ action: 'adjust', kind: 'validation', fields: ['reason'] });
  });

  it('tells a refusal for an attempt graded in the Motor from any other conflict', () => {
    const errors: unknown[] = [];
    const adjust = (): void => {
      service
        .adjustGrade('a1', { quality: 80, reason: 'Compila.', codeReviewId: null })
        .subscribe({ error: (value: unknown) => errors.push(value) });
    };

    adjust();
    http
      .expectOne(GRADES)
      .flush(
        { type: 'https://tpi.utn.frc/errors/grade-adjustment-manual-grading' },
        { status: 409, statusText: 'Conflict' },
      );
    adjust();
    http
      .expectOne(GRADES)
      .flush(
        { type: 'https://tpi.utn.frc/errors/grade-adjustment-conflict' },
        { status: 409, statusText: 'Conflict' },
      );

    expect(errors).toEqual([
      { action: 'adjust', kind: 'manualGrading', fields: [] },
      { action: 'adjust', kind: 'conflict', fields: [] },
    ]);
  });

  it('does not read anything without an attempt', () => {
    TestBed.runInInjectionContext(() => service.review(() => undefined));
    TestBed.tick();
    http.expectNone(() => true);
  });

  it('adds a comment to the draft with snake_case fields, without the toast', () => {
    let saved: unknown = null;
    service
      .addComment('a1', {
        path: 'src/Calculator.java',
        startLine: 10,
        endLine: 10,
        body: 'Falta el punto y coma.',
        suggestion: 'return total;',
      })
      .subscribe(value => (saved = value));
    const request = http.expectOne(`${BASE}/draft/comments`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      path: 'src/Calculator.java',
      start_line: 10,
      end_line: 10,
      body: 'Falta el punto y coma.',
      suggestion: 'return total;',
    });
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({
      comment_id: 'c1',
      path: 'src/Calculator.java',
      start_line: 10,
      end_line: 10,
      body: 'Falta el punto y coma.',
      suggestion: 'return total;',
      created_at: '2026-10-20T10:00:00Z',
      updated_at: '2026-10-20T10:00:00Z',
    });
    expect(saved).toMatchObject({ commentId: 'c1', startLine: 10 });
  });

  it('edits a draft comment without sending the path', () => {
    service
      .editComment('a1', 'c1', { startLine: 9, endLine: 10, body: 'Nuevo', suggestion: null })
      .subscribe();
    const request = http.expectOne(`${BASE}/draft/comments/c1`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({
      start_line: 9,
      end_line: 10,
      body: 'Nuevo',
      suggestion: null,
    });
    request.flush({});
  });

  it('deletes a draft comment', () => {
    let done = false;
    service.deleteComment('a1', 'c1').subscribe(() => (done = true));
    const request = http.expectOne(`${BASE}/draft/comments/c1`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 204, statusText: 'No Content' });
    expect(done).toBe(true);
  });

  it('publishes the draft with its optional summary', () => {
    let published: unknown = null;
    service.publish('a1', 'Buen trabajo').subscribe(value => (published = value));
    const request = http.expectOne(`${BASE}/draft/publish`);
    expect(request.request.body).toEqual({ summary: 'Buen trabajo' });
    request.flush({ ...WIRE_REVIEW, state: 'PUBLISHED', published_at: '2026-10-21T09:00:00Z' });
    expect(published).toMatchObject({ reviewId: 'r1', state: 'PUBLISHED' });
  });

  describe('failures', () => {
    it('maps a 409 on publication to a conflict of that action', () => {
      const errors: unknown[] = [];
      service.publish('a1', null).subscribe({ error: value => errors.push(value) });
      http
        .expectOne(`${BASE}/draft/publish`)
        .flush({ code: 'NOTHING_TO_PUBLISH' }, { status: 409, statusText: 'Conflict' });
      expect(errors).toEqual([{ action: 'publish', kind: 'conflict', fields: [] }]);
    });

    it('lists the invalid fields of a 400 on the comment', () => {
      const errors: unknown[] = [];
      service
        .addComment('a1', {
          path: 'src/Calculator.java',
          startLine: 0,
          endLine: 0,
          body: '',
          suggestion: null,
        })
        .subscribe({ error: value => errors.push(value) });
      http.expectOne(`${BASE}/draft/comments`).flush(
        {
          errors: [
            { field: 'start_line', code: 'x' },
            { field: 'body', code: 'y' },
          ],
        },
        { status: 400, statusText: 'Bad Request' },
      );
      expect(errors).toEqual([
        { action: 'save', kind: 'validation', fields: ['start_line', 'body'] },
      ]);
    });

    it.each([
      [403, 'forbidden'],
      [404, 'notFound'],
      [503, 'serviceDown'],
      [500, 'failed'],
    ] as const)('maps HTTP %i to %s, with no fields', (status, kind) => {
      const errors: unknown[] = [];
      service.deleteComment('a1', 'c1').subscribe({ error: value => errors.push(value) });
      http.expectOne(`${BASE}/draft/comments/c1`).flush({}, { status, statusText: 'error' });
      expect(errors).toEqual([{ action: 'delete', kind, fields: [] }]);
    });
  });
});
