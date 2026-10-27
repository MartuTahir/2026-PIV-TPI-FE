import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';
import { ManualCorrectionService } from '../../data-access/manual-correction.service';
import { TeacherAttemptDetailPageComponent } from './teacher-attempt-detail-page.component';

const REVIEW_URL = '/api/theoretical-challenge/attempts/att-1/teacher-review';
const HISTORY_URL = '/api/theoretical-challenge/corrections/eval-1/rectifications';
const TOTAL_URL = '/api/theoretical-challenge/corrections/eval-1/total-grade';

/** The review as the back sends it (snake_case): two questions of 50 points each, on 100. */
const reviewBody = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  attempt_id: 'att-1',
  evaluation_id: 'eval-1',
  student_name: 'Ana Pérez',
  status: 'GRADED',
  grade_scale: 100,
  answers_revealed: false,
  effective_grade: 72.5,
  manually_adjusted: false,
  integrity_flags: [],
  questions: [
    {
      correction_id: 'c-1',
      position: 1,
      item_version_id: 1,
      statement: 'Primera',
      type_label: 'Abierta',
      answered: true,
      lines: [{ label: null, text: 'Una respuesta' }],
      answer_key: null,
      outcome: 'partial',
      points_obtained: 36.25,
      points_possible: 50,
      teacher_feedback: null,
    },
    {
      correction_id: 'c-2',
      position: 2,
      item_version_id: 2,
      statement: 'Segunda',
      type_label: 'Abierta',
      answered: true,
      lines: [{ label: null, text: 'Otra respuesta' }],
      answer_key: null,
      outcome: 'partial',
      points_obtained: 36.25,
      points_possible: 50,
      teacher_feedback: null,
    },
  ],
  ...overrides,
});

/**
 * The manual correction queue reads its own lists as soon as it exists; the page only needs its
 * settle call, so the spec swaps it for a fake and keeps the HTTP calls of this page alone.
 */
const manualCorrection = {
  settle: vi.fn(() => of({ correctionId: 'c-2', pointsObtained: 45, challengeGraded: false })),
};

describe('TeacherAttemptDetailPageComponent (10.2, 10.3b, 10.6)', () => {
  let fixture: ComponentFixture<TeacherAttemptDetailPageComponent>;
  let http: HttpTestingController;
  let page: TeacherAttemptDetailPageComponent;

  /** The members the template calls, typed without their protected modifiers. */
  const ui = (): {
    typePoints(itemVersionId: number, text: string): void;
    typeTotal(text: string): void;
    reason: { set(value: string): void };
    correct(): void;
    canLeave(url: string): boolean;
    pointsError(question: { itemVersionId: number; correctionId: string | null }): string;
  } => page as never;

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  /**
   * Lets the resources take the answer. Not `whenStable()`: the page keeps a loader running, so the
   * zone never reports stable here.
   */
  const settled = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0));

  /** The requests to a URL that are still waiting for an answer. */
  const live = (url: string): TestRequest[] =>
    http.match(url).filter(request => !request.cancelled);

  /** Answers the pending reads: the review first, then the history it unlocks. */
  const answerPending = async (review: Record<string, unknown> = reviewBody()): Promise<void> => {
    TestBed.tick();
    // A reload cancels the read it replaces: only the live requests get an answer.
    live(REVIEW_URL).forEach(request => request.flush(review));
    await settled();
    TestBed.tick();
    live(HISTORY_URL).forEach(request => request.flush([]));
    await settled();
    fixture.detectChanges();
  };

  const open = async (review: Record<string, unknown> = reviewBody()): Promise<void> => {
    fixture.componentRef.setInput('attemptId', 'att-1');
    fixture.detectChanges();
    await answerPending(review);
  };

  beforeEach(() => {
    manualCorrection.settle.mockClear();
    TestBed.configureTestingModule({
      imports: [TeacherAttemptDetailPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: ManualCorrectionService, useValue: manualCorrection },
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TeacherAttemptDetailPageComponent);
    page = fixture.componentInstance;
  });

  afterEach(() => {
    http.verify();
  });

  it('shows the effective grade and names it as adjusted when the professor set it by hand', async () => {
    await open(reviewBody({ manually_adjusted: true }));

    expect(text()).toContain('72,50');
    expect(text()).toContain('Nota ajustada por el profesor');
  });

  it('does not name the grade as adjusted when it is the calculated one', async () => {
    await open();

    expect(text()).not.toContain('Nota ajustada por el profesor');
  });

  it('refuses a points value above the question maximum without calling the backend', async () => {
    await open();

    ui().typePoints(2, '60');
    fixture.detectChanges();

    expect(ui().pointsError({ itemVersionId: 2, correctionId: 'c-2' })).toContain('50');
    ui().correct();
    expect(manualCorrection.settle).not.toHaveBeenCalled();
    expect(http.match(() => true)).toEqual([]);
  });

  it('previews 72,50 becoming 81,25 (+8,75) while the professor edits a question', async () => {
    await open();

    ui().typePoints(1, '45');
    fixture.detectChanges();

    expect(text()).toContain('72,50 → 81,25 (+8,75)');
    expect(text()).toContain('Cambios sin aplicar');
  });

  it('keeps the grade still and warns when the grade is adjusted by hand', async () => {
    await open(reviewBody({ manually_adjusted: true }));

    ui().typePoints(1, '45');
    fixture.detectChanges();

    expect(text()).toContain('72,50 → 72,50');
    expect(text()).toContain('no modifica la nota ajustada');
  });

  it('asks before leaving with unapplied changes, and lets go when there are none', async () => {
    await open();

    expect(ui().canLeave('/somewhere')).toBe(true);

    ui().typePoints(1, '45');
    expect(ui().canLeave('/somewhere')).toBe(false);
  });

  it('sends each changed question through the correction, with the reason', async () => {
    await open();

    ui().typePoints(2, '45');
    ui().reason.set('Error al sumar');
    ui().correct();

    expect(manualCorrection.settle).toHaveBeenCalledWith('c-2', 45, 'Error al sumar');
    http.expectNone(TOTAL_URL);
    await answerPending(reviewBody());
  });

  it('sends the total grade only when the professor typed a different one', async () => {
    await open();

    ui().typeTotal('80');
    fixture.detectChanges();
    ui().correct();

    const request = http.expectOne(TOTAL_URL);
    expect(request.request.body).toEqual({ grade: 80 });
    request.flush({ grade: 80, grade_revision: 2, audit_id: 7, changed: true });
    await answerPending(reviewBody());
  });

  it('shows the field error the backend names for the total, without losing the typed values', async () => {
    await open();

    ui().typeTotal('80');
    ui().correct();
    http.expectOne(TOTAL_URL).flush(
      {
        type: 'about:blank',
        title: 'Validation',
        status: 422,
        detail: 'invalid',
        instance: '/x',
        request_id: 'r',
        code: 'VALIDATION_FAILED',
        errors: [
          { field: 'grade', code: 'VALIDATION_RANGE', params: {}, message: 'Fuera de rango' },
        ],
      },
      { status: 422, statusText: 'Unprocessable Content' },
    );
    await answerPending(reviewBody());

    expect(text()).toContain('Fuera de rango');
    expect(text()).toContain('No pudimos guardar los cambios');
  });
});
