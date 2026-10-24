import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { AttemptReviewService } from '../../data-access/attempt-review.service';
import { AttemptResult, StudentContent } from '../../data-access/student-attempt.models';
import { ApiError } from '../../../../../core/models/problem-details.model';
import { AttemptReviewPageComponent, reviewErrorKey } from './attempt-review-page.component';

describe('AttemptReviewPageComponent', () => {
  const ATTEMPT = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
  const view: StudentContent = {
    contentId: 'c-1',
    questions: [
      {
        itemVersionId: 1,
        statement: 'Java compila a bytecode',
        type: 'TRUE_FALSE',
        points: 25,
        payload: {},
      },
      {
        itemVersionId: 2,
        statement: 'Cuanto es a + b',
        type: 'CALCULATED',
        points: 25,
        payload: { values: { a: 2, b: 3 } },
      },
      {
        itemVersionId: 3,
        statement: 'Elegi dos',
        type: 'MULTIPLE_CHOICE',
        points: 25,
        payload: { options: ['A', 'B', 'C'] },
      },
      {
        itemVersionId: 4,
        statement: 'Explica la JVM',
        type: 'OPEN_ANSWER',
        points: 25,
        payload: {},
      },
    ],
    draft: {
      savedAt: 'x',
      answers: [
        { itemVersionId: 1, response: { value: true } },
        { itemVersionId: 2, response: { value: 6 } },
        { itemVersionId: 3, response: { selectedIndexes: [0, 1] } },
        { itemVersionId: 4, response: { answer: 'Maquina virtual' } },
      ],
    },
  };
  const result = (over: Partial<AttemptResult> = {}): AttemptResult => ({
    attemptId: ATTEMPT,
    status: 'GRADED',
    submitted: true,
    correction: 'DEFERRED',
    grade: 50,
    submittedAt: null,
    items: [
      { itemVersionId: 1, pointsObtained: 25, pointsPossible: 25 },
      { itemVersionId: 2, pointsObtained: 0, pointsPossible: 25 },
      { itemVersionId: 3, pointsObtained: 12.5, pointsPossible: 25 },
      { itemVersionId: 4, pointsObtained: null, pointsPossible: 25 },
    ],
    ...over,
  });

  const service = { load: vi.fn() };
  let fixture: ComponentFixture<AttemptReviewPageComponent>;

  const text = (): string =>
    (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
  const questionAt = (index: number): HTMLElement =>
    (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('li.question')[index];

  const render = (): void => {
    fixture = TestBed.createComponent(AttemptReviewPageComponent);
    fixture.componentRef.setInput('attemptId', ATTEMPT);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
  };

  beforeEach(() => {
    service.load.mockReset();
    service.load.mockReturnValue(of({ view, result: result() }));
    TestBed.configureTestingModule({
      providers: [
        { provide: AttemptReviewService, useValue: service },
        provideSpanishI18n(),
        provideRouter([]),
      ],
    });
  });

  it('shows the code a question asked about, as a code block', () => {
    service.load.mockReturnValue(
      of({
        view: {
          ...view,
          questions: [
            { ...view.questions[0], statement: '¿Qué imprime?\n\n```java\nprint(6);\n```' },
            ...view.questions.slice(1),
          ],
        },
        result: result(),
      }),
    );
    render();

    expect(questionAt(0).querySelector('generic-code-block')).not.toBeNull();
    expect(text()).not.toContain('```');
  });

  it('shows each answered question with its state and points, in text and not only in color', () => {
    render();

    expect(service.load).toHaveBeenCalledWith(ATTEMPT);
    expect(text()).toContain('Mis respuestas');
    expect(questionAt(0).textContent).toContain('Java compila a bytecode');
    expect(questionAt(0).textContent).toContain('Correcta');
    expect(questionAt(0).textContent).toContain('Verdadero');
    expect(questionAt(0).textContent).toContain('25,00 de 25,00 pts');
    expect(questionAt(1).textContent).toContain('Incorrecta');
    expect(questionAt(1).textContent).toContain('a = 2');
    expect(questionAt(1).textContent).toContain('6');
    expect(questionAt(2).textContent).toContain('Parcialmente correcta');
    expect(questionAt(2).textContent).toContain('A');
    expect(questionAt(2).textContent).toContain('B');
    expect(questionAt(2).textContent).toContain('12,50 de 25,00 pts');
    expect(text()).toContain('Tu nota: 50,00 / 100');
    expect(text()).toContain('1 de 4 correctas');
  });

  it('marks a question a professor still has to grade as pending (HU30-CA2)', () => {
    render();

    expect(questionAt(3).getAttribute('data-outcome')).toBe('pending');
    expect(questionAt(3).textContent).toContain('Pendiente de corrección');
    expect(questionAt(3).textContent).toContain('Maquina virtual');
    expect(questionAt(3).textContent).toContain('Sin puntaje de 25,00 pts');
  });

  it('says so when a question was left blank', () => {
    service.load.mockReturnValue(of({ view: { ...view, draft: null }, result: result() }));
    render();

    expect(questionAt(0).textContent).toContain('No respondiste esta pregunta.');
  });

  it('explains the state of an attempt a professor is still grading', () => {
    service.load.mockReturnValue(
      of({ view, result: result({ status: 'UNDER_REVIEW', grade: null }) }),
    );
    render();

    expect(text()).toContain('En corrección');
    expect(text()).not.toContain('Tu nota');
  });

  it('does not review an attempt that was not submitted', () => {
    service.load.mockReturnValue(
      of({ view, result: result({ status: 'OPEN', submitted: false, grade: null, items: [] }) }),
    );
    render();

    expect(text()).toContain('Todavía no entregaste este intento');
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('li.question').length).toBe(0);
  });

  it('shows a load error without the list', () => {
    service.load.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    render();

    expect(text()).toContain('No pudimos abrir tus respuestas');
    expect(text()).toContain('no respondió');
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('li.question').length).toBe(0);
  });

  it('tells the student that the attempt is not theirs on 403, and that it does not exist on 404', () => {
    service.load.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    render();
    expect(text()).toContain('Este intento no es tuyo');

    service.load.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    render();
    expect(text()).toContain('Este intento no existe');
  });

  it('tells the student that the attempt is not theirs on 403, and that it does not exist on 404, even when wrapped in ApiError', () => {
    const apiError403 = new ApiError(
      {
        type: 'about:blank',
        title: 'Forbidden',
        status: 403,
        detail: '',
        instance: '',
        requestId: '',
      },
      'access-denied',
    );
    service.load.mockReturnValue(throwError(() => apiError403));
    render();
    expect(text()).toContain('Este intento no es tuyo');

    const apiError404 = new ApiError(
      {
        type: 'about:blank',
        title: 'Not Found',
        status: 404,
        detail: '',
        instance: '',
        requestId: '',
      },
      'not-found',
    );
    service.load.mockReturnValue(throwError(() => apiError404));
    render();
    expect(text()).toContain('Este intento no existe');
  });

  describe('reviewErrorKey', () => {
    it('maps 404 ApiError to notFound', () => {
      const err = new ApiError(
        {
          type: 'about:blank',
          title: 'Not Found',
          status: 404,
          detail: '',
          instance: '',
          requestId: '',
        },
        'not-found',
      );
      expect(reviewErrorKey(err)).toBe('theoretical.attempt.review.notFound');
    });

    it('maps 403 ApiError to forbidden', () => {
      const err = new ApiError(
        {
          type: 'about:blank',
          title: 'Forbidden',
          status: 403,
          detail: '',
          instance: '',
          requestId: '',
        },
        'access-denied',
      );
      expect(reviewErrorKey(err)).toBe('theoretical.attempt.review.forbidden');
    });

    it('maps 500 ApiError to generic', () => {
      const err = new ApiError(
        {
          type: 'about:blank',
          title: 'Server error',
          status: 500,
          detail: '',
          instance: '',
          requestId: '',
        },
        null,
      );
      expect(reviewErrorKey(err)).toBe('theoretical.attempt.review.generic');
    });
  });

  it('offers a link back to the attempt', () => {
    render();

    const back = (fixture.nativeElement as HTMLElement).querySelector('app-back-link');
    expect(back?.querySelector('a')?.getAttribute('href')).toBe(
      `/challenges/theoretical/attempts/${ATTEMPT}`,
    );
  });
});
