import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';
import { ManualCorrectionService } from '../../data-access/manual-correction.service';
import {
  TeacherAttemptDetailPageComponent,
  studentNameOf,
} from './teacher-attempt-detail-page.component';

const REVIEW_URL = '/api/theoretical-challenge/attempts/att-1/teacher-review';
const TOTAL_URL = '/api/theoretical-challenge/attempts/att-1/teacher-total-grade';
const OLD_HISTORY_URL = '/api/theoretical-challenge/corrections/eval-1/rectifications';
const NAMES_URL = '/api/users/profile/mini/by-ids';

/**
 * The review as the back sends it (snake_case, TeacherAttemptReviewResponse): two open answers of
 * 50 points each, on 100. Each question with a manual correction gets its id in `corrections`.
 */
const reviewBody = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  attempt_id: 'att-1',
  status: 'GRADED',
  grade: 72.5,
  grade_scale: 100,
  answers_revealed: true,
  questions: [
    {
      position: 1,
      item_version_id: 1,
      statement: 'Primera',
      type: 'OPEN_ANSWER',
      answered: true,
      student_response: { answer: 'Una respuesta' },
      outcome: 'PARTIAL',
      points_obtained: 36.25,
      points_possible: 50,
      correct_answer: null,
      grading_item_version_id: 1,
      grading_payload: null,
      grading_response: null,
      teacher_feedback: null,
      ai_assisted: false,
    },
    {
      position: 2,
      item_version_id: 2,
      statement: 'Segunda',
      type: 'OPEN_ANSWER',
      answered: true,
      student_response: { answer: 'Otra respuesta' },
      outcome: 'PARTIAL',
      points_obtained: 36.25,
      points_possible: 50,
      correct_answer: null,
      grading_item_version_id: 2,
      grading_payload: null,
      grading_response: null,
      teacher_feedback: null,
      ai_assisted: false,
    },
  ],
  effective_grade: 72.5,
  manually_adjusted: false,
  rectifications: [],
  integrity_flags: [],
  corrections: [
    { item_version_id: 1, correction_id: 'c-1' },
    { item_version_id: 2, correction_id: 'c-2' },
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
    confirmLeave(): void;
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

  /** Answers the pending review read; a reload cancels the read it replaces, so only live ones count. */
  const answerPending = async (review: Record<string, unknown> = reviewBody()): Promise<void> => {
    TestBed.tick();
    live(REVIEW_URL).forEach(request => request.flush(review));
    await settled();
    fixture.detectChanges();
  };

  /** Creates the page; the student's name, if any, is read when the page is created. */
  const create = (): void => {
    fixture = TestBed.createComponent(TeacherAttemptDetailPageComponent);
    page = fixture.componentInstance;
  };

  const open = async (review: Record<string, unknown> = reviewBody()): Promise<void> => {
    create();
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
    history.replaceState(null, '');
  });

  afterEach(() => {
    history.replaceState(null, '');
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

  it('shows a generic label when the tracking page passed no student name', async () => {
    await open();

    expect(text()).toContain('Alumno sin nombre disponible');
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

  it('refuses negative points without calling the backend', async () => {
    await open();

    ui().typePoints(2, '-5');
    fixture.detectChanges();

    expect(ui().pointsError({ itemVersionId: 2, correctionId: 'c-2' })).not.toBe('');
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

  it('previews where the total lands on the first correction, when nothing is graded yet (D-I)', async () => {
    const ungraded = reviewBody();
    (ungraded['questions'] as Record<string, unknown>[]).forEach(question => {
      question['points_obtained'] = null;
      question['outcome'] = null;
    });
    ungraded['effective_grade'] = null;
    await open(ungraded);

    ui().typePoints(1, '45');
    ui().typePoints(2, '30');
    fixture.detectChanges();

    expect(text()).toContain('Con estos puntajes la nota total quedaría en 75,00.');
    expect(text()).not.toContain('Sin cambios en los puntajes.');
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

  it('asks again after an agreed navigation is cancelled by another guard', async () => {
    await open();
    TestBed.inject(Router).resetConfig([
      { path: 'somewhere', canActivate: [(): boolean => false], children: [] },
    ]);
    ui().typePoints(1, '45');
    fixture.detectChanges();

    expect(ui().canLeave('/somewhere')).toBe(false);
    ui().confirmLeave();
    await settled();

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

  it('sends the total grade to the attempt, in the scale of the questionnaire, only when it changed', async () => {
    await open();

    ui().typeTotal('80');
    fixture.detectChanges();
    ui().correct();

    const request = http.expectOne(TOTAL_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ grade: 80 });
    request.flush({ grade: 80, grade_revision: 2, audit_id: 'a-7', changed: true });
    await answerPending(reviewBody());
  });

  it('sends the total only after the questions are corrected, so the typed total is the one that stays', async () => {
    await open();

    ui().typePoints(2, '45');
    ui().typeTotal('80');
    ui().reason.set('Error al sumar');
    fixture.detectChanges();
    ui().correct();

    expect(manualCorrection.settle).toHaveBeenCalledWith('c-2', 45, expect.any(String));
    const request = http.expectOne(TOTAL_URL);
    expect(request.request.body).toEqual({ grade: 80, reason: 'Error al sumar' });
    request.flush({ grade: 80, grade_revision: 2, audit_id: 'a-8', changed: true });
    await answerPending(reviewBody());
  });

  it('does not send the total when the typed one equals the current grade', async () => {
    await open();

    ui().typeTotal('72.5');
    ui().reason.set('Sin cambios');
    fixture.detectChanges();
    ui().correct();

    http.expectNone(TOTAL_URL);
    expect(manualCorrection.settle).not.toHaveBeenCalled();
  });

  it('sends a total typed on a scale of 10 as typed (8, not 80), while the grade stays on 100 for the screen', async () => {
    await open(reviewBody({ grade_scale: 10 }));

    ui().typeTotal('8');
    fixture.detectChanges();
    ui().correct();

    const request = http.expectOne(TOTAL_URL);
    expect(request.request.body).toEqual({ grade: 8 });
    request.flush({ grade: 80, grade_revision: 2, audit_id: 'a-8', changed: true });
    await answerPending(reviewBody({ grade_scale: 10 }));
  });

  it('shows the catalogue field error for the total without exposing backend text or losing typed values', async () => {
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
          {
            field: 'grade',
            code: 'VALIDATION_OUT_OF_RANGE',
            params: {},
            message: 'Backend text must stay hidden',
          },
        ],
      },
      { status: 422, statusText: 'Unprocessable Content' },
    );
    await answerPending(reviewBody());

    expect(text()).toContain('Un valor está fuera del rango permitido.');
    expect(text()).not.toContain('Backend text must stay hidden');
    expect(text()).toContain('No pudimos guardar los cambios');
  });

  const historyReview = (extra: Record<string, unknown> = {}): Record<string, unknown> =>
    reviewBody({
      rectifications: [
        {
          audit_id: 'a-1',
          grade_revision: 2,
          previous_grade: 50,
          new_grade: 75,
          origin: 'TOTAL_ADJUSTMENT',
          reason: 'Ajuste del docente sin motivo indicado',
          actor_id: 'user-42',
          rectified_at: '2026-10-20T12:00:00Z',
          ...extra,
        },
      ],
      manually_adjusted: true,
    });

  /** Presses "Historial de rectificaciones", which opens the drawer with the history. */
  const openHistory = (): void => {
    const button = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('generic-button'),
    ).find(candidate => candidate.textContent?.includes('Historial de rectificaciones'));
    (button as HTMLElement).click();
    fixture.detectChanges();
    TestBed.tick();
  };

  it('keeps the history of grade changes behind a button, and reads it from the review without the id', async () => {
    await open(historyReview());

    expect(http.match(OLD_HISTORY_URL)).toEqual([]);
    expect(text()).not.toContain('sin motivo indicado');
    openHistory();
    http
      .expectOne(NAMES_URL)
      .flush([{ id: 'user-42', found: true, first_names: 'Prof', last_names: 'Uno' }]);
    await settled();
    fixture.detectChanges();

    expect(text()).toContain('Nota total ajustada');
    expect(text()).toContain('sin motivo indicado');
    expect(text()).toContain('Autor del cambio: Prof Uno');
    expect(text()).not.toContain('user-42');
    expect(text()).not.toContain('Ajuste del docente sin motivo indicado');
  });

  it('shows the author the back named without asking for the account', async () => {
    await open(historyReview({ actor_name: 'Ana Docente' }));

    openHistory();

    expect(text()).toContain('Autor del cambio: Ana Docente');
    http.expectNone(NAMES_URL);
  });

  it('falls back to a generic author when the account cannot be named', async () => {
    await open(historyReview());

    openHistory();
    http.expectOne(NAMES_URL).flush([{ id: 'user-42', found: false }]);
    await settled();
    fixture.detectChanges();

    expect(text()).toContain('Autor del cambio: Docente');
  });

  it('shows the readable answer key of a question that has one', async () => {
    await open(
      reviewBody({
        questions: [
          {
            position: 1,
            item_version_id: 1,
            statement: 'Elegí',
            type: 'MULTIPLE_CHOICE',
            answered: true,
            student_response: { selected_index: 0 },
            outcome: 'INCORRECT',
            points_obtained: 0,
            points_possible: 100,
            correct_answer: { correct_index: 1 },
            grading_item_version_id: 1,
            grading_payload: { options: ['Opción A', 'Opción B'] },
            grading_response: { selected_index: 0 },
            teacher_feedback: null,
            ai_assisted: false,
          },
        ],
        corrections: [],
      }),
    );

    expect(text()).toContain('Respuesta correcta');
    expect(text()).toContain('Opción B');
  });

  describe('attempt switcher', () => {
    const ATTEMPTS_URL = '/api/engine-challenge/courses/cohort-1/challenges/ch-1/attempts';

    /** Opens the attempt `att-2` with the course, challenge and student the tracking page passes. */
    const openWithStudent = async (): Promise<void> => {
      create();
      fixture.componentRef.setInput('attemptId', 'att-1');
      fixture.componentRef.setInput('cohortId', 'cohort-1');
      fixture.componentRef.setInput('challengeId', 'ch-1');
      fixture.componentRef.setInput('studentId', 'stu-1');
      fixture.detectChanges();
      TestBed.tick();
      http.expectOne(ATTEMPTS_URL).flush([
        { attempt_id: 'att-2', student_id: 'stu-1', attempt_number: 2 },
        { attempt_id: 'other', student_id: 'stu-2', attempt_number: 1 },
        { attempt_id: 'att-1', student_id: 'stu-1', attempt_number: 1 },
      ]);
      http
        .expectOne(NAMES_URL)
        .flush([{ id: 'stu-1', found: true, first_names: 'Ana', last_names: 'Perez' }]);
      await answerPending();
    };

    it('lists only the attempts of that student, first to last, and marks the one on screen', async () => {
      await openWithStudent();

      const buttons = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('.attempt-switcher generic-button'),
      );
      expect(buttons.map(button => button.textContent?.trim())).toEqual(['Intento 1', 'Intento 2']);
      expect(buttons.map(button => button.getAttribute('aria-current'))).toEqual(['true', null]);
    });

    it('names the student by account when the navigation did not carry the name', async () => {
      await openWithStudent();

      expect(text()).toContain('Ana Perez');
    });

    it('goes back to the tracking it was opened from, and keeps that origin when switching', async () => {
      await openWithStudent();
      fixture.componentRef.setInput('from', 'tracking');
      fixture.detectChanges();
      const back = (fixture.nativeElement as HTMLElement).querySelector('a[href*="/tracking"]');
      expect(back?.getAttribute('href')).toBe('/challenges/ch-1/tracking?cohortId=cohort-1');
      expect(back?.textContent).toContain('Volver al seguimiento de entregas');

      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      (fixture.nativeElement as HTMLElement)
        .querySelectorAll<HTMLElement>('.attempt-switcher generic-button')[1]
        .click();
      expect(navigate.mock.calls[0][0]).toEqual([
        '/challenges/theoretical/teacher/attempts',
        'att-2',
      ]);
      expect(navigate.mock.calls[0][1]).toMatchObject({ queryParams: { from: 'tracking' } });
    });

    it('moves to another attempt keeping the course, the challenge and the student', async () => {
      await openWithStudent();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      (fixture.nativeElement as HTMLElement)
        .querySelectorAll<HTMLElement>('.attempt-switcher generic-button')[1]
        .click();

      expect(navigate).toHaveBeenCalledWith(['/challenges/theoretical/teacher/attempts', 'att-2'], {
        queryParams: {
          cohortId: 'cohort-1',
          challengeId: 'ch-1',
          studentId: 'stu-1',
          from: undefined,
        },
        state: { studentName: 'Ana Perez' },
      });
    });
  });
});

describe('studentNameOf (the name the tracking page passes in the navigation state)', () => {
  it('reads the student name from the state', () => {
    expect(studentNameOf({ studentName: 'Ana Pérez' })).toBe('Ana Pérez');
  });

  it('reads no name when the state has none, a blank one or one that is not text', () => {
    expect(studentNameOf(null)).toBeNull();
    expect(studentNameOf({})).toBeNull();
    expect(studentNameOf({ studentName: '   ' })).toBeNull();
    expect(studentNameOf({ studentName: 7 })).toBeNull();
  });
});
