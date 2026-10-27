import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import {
  RECTIFICATION_REASON_MAX_LENGTH,
  rectificationsEndpoint,
  teacherReviewEndpoint,
  totalGradeEndpoint,
} from './teacher-attempt-review';
import { TeacherAttemptReviewService } from './teacher-attempt-review.service';

const settled = (): Promise<void> => TestBed.inject(ApplicationRef).whenStable();

describe('TeacherAttemptReviewService (10.2, 10.3b)', () => {
  let service: TeacherAttemptReviewService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(TeacherAttemptReviewService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('builds the endpoints of the professor view, the history and the total under the base path', () => {
    expect(teacherReviewEndpoint('att-1')).toBe(
      '/theoretical-challenge/attempts/att-1/teacher-review',
    );
    expect(rectificationsEndpoint('eval-1')).toBe(
      '/theoretical-challenge/corrections/eval-1/rectifications',
    );
    expect(totalGradeEndpoint('eval-1')).toBe(
      '/theoretical-challenge/corrections/eval-1/total-grade',
    );
  });

  it('reads the professor view of the attempt in camelCase', async () => {
    const attemptId = signal('att-1');
    const review = TestBed.runInInjectionContext(() => service.review(() => attemptId()));
    TestBed.tick();

    http.expectOne('/api/theoretical-challenge/attempts/att-1/teacher-review').flush({
      attempt_id: 'att-1',
      evaluation_id: 'eval-1',
      grade_scale: 10,
      answers_revealed: true,
      effective_grade: 66.67,
      manually_adjusted: true,
      integrity_flags: [{ code: 'LEFT_EXAM', status: 'OPEN' }],
      questions: [],
    });
    await settled();

    expect(review.value()?.evaluationId).toBe('eval-1');
    expect(review.value()?.manuallyAdjusted).toBe(true);
    expect(review.value()?.gradeScale).toBe(10);
    expect(review.value()?.integrityFlags[0].code).toBe('LEFT_EXAM');
  });

  it('waits for the evaluation before it reads the history of rectifications', async () => {
    const evaluation = signal<string | null>(null);
    const history = TestBed.runInInjectionContext(() => service.rectifications(() => evaluation()));
    TestBed.tick();
    http.expectNone('/api/theoretical-challenge/corrections/eval-1/rectifications');

    evaluation.set('eval-1');
    TestBed.tick();
    http.expectOne('/api/theoretical-challenge/corrections/eval-1/rectifications').flush([
      {
        previous_grade: 50,
        new_grade: 75,
        reason: null,
        origin: 'TOTAL_ADJUSTMENT',
        professor_name: 'Ana',
      },
    ]);
    await settled();

    expect(history.value()?.[0]).toEqual(
      expect.objectContaining({ previousGrade: 50, newGrade: 75, reason: null }),
    );
  });

  it('sends the total without a reason when the reason is blank (it is optional)', () => {
    service.setTotalGrade('eval-1', 75, '   ').subscribe();

    const request = http.expectOne('/api/theoretical-challenge/corrections/eval-1/total-grade');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ grade: 75 });
    request.flush({ grade: 75, grade_revision: 2, audit_id: 9, changed: true });
  });

  it('sends the trimmed reason with the total when there is one', () => {
    service.setTotalGrade('eval-1', 80, '  Recorrección por error de tipeo ').subscribe();

    const request = http.expectOne('/api/theoretical-challenge/corrections/eval-1/total-grade');
    expect(request.request.body).toEqual({ grade: 80, reason: 'Recorrección por error de tipeo' });
    request.flush({ grade: 80, grade_revision: 3, audit_id: 10, changed: true });
  });

  it('keeps the reason limit of the back (2000 characters)', () => {
    expect(RECTIFICATION_REASON_MAX_LENGTH).toBe(2000);
  });
});
