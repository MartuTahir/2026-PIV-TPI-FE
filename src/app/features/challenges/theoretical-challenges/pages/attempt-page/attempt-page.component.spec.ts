import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { AttemptResult } from '../../data-access/student-attempt.models';
import { StudentAttemptService } from '../../data-access/student-attempt.service';
import { AUTOSAVE_DELAY_MS, AttemptPageComponent } from './attempt-page.component';

describe('AttemptPageComponent', () => {
  const ATTEMPT = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
  const open: AttemptResult = {
    attemptId: ATTEMPT,
    status: 'OPEN',
    submitted: false,
    correction: null,
    grade: null,
    submittedAt: null,
    items: [],
  };
  const view = {
    contenidoId: 'c-1',
    questions: [
      {
        itemVersionId: 7,
        statement: 'Java compila a bytecode',
        type: 'TRUE_FALSE',
        points: 100,
        payload: {},
      },
    ],
    draft: null,
  };

  const service = {
    view: vi.fn(),
    result: vi.fn(),
    saveDraft: vi.fn(),
    submit: vi.fn(),
  };

  let fixture: ComponentFixture<AttemptPageComponent>;

  const pageText = (): string =>
    (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';

  const render = (): AttemptPageComponent => {
    fixture = TestBed.createComponent(AttemptPageComponent);
    fixture.componentRef.setInput('attemptId', ATTEMPT);
    fixture.detectChanges();
    TestBed.tick();
    return fixture.componentInstance;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    Object.values(service).forEach(mock => mock.mockReset());
    service.view.mockReturnValue(of(view));
    service.result.mockReturnValue(of(open));
    service.saveDraft.mockReturnValue(of({ savedAt: '2026-09-26T15:00:00Z' }));
    TestBed.configureTestingModule({
      providers: [{ provide: StudentAttemptService, useValue: service }],
    });
  });

  afterEach(() => vi.useRealTimers());

  it('loads the questions and restores the saved draft', () => {
    service.view.mockReturnValue(
      of({
        ...view,
        draft: { answers: [{ itemVersionId: 7, response: { value: true } }], savedAt: 'x' },
      }),
    );
    const page = render();

    expect(service.view).toHaveBeenCalledWith(ATTEMPT);
    expect(page.answers()).toEqual({ 7: { value: true } });
    expect(page.saveState()).toBe('saved');
  });

  it('autosaves once, shortly after the last change (HU61)', () => {
    const page = render();

    page.answer(7, { value: false });
    page.answer(7, { value: true });
    expect(service.saveDraft).not.toHaveBeenCalled();

    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    expect(service.saveDraft).toHaveBeenCalledTimes(1);
    expect(service.saveDraft).toHaveBeenCalledWith(ATTEMPT, [
      { itemVersionId: 7, response: { value: true } },
    ]);
    expect(page.saveState()).toBe('saved');
  });

  it('shows the save error instead of staying in "saving"', () => {
    service.saveDraft.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    const page = render();

    page.answer(7, { value: true });
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);

    expect(page.saveState()).toBe('error');
  });

  it('flushes the pending answer before submitting, then shows the grade and its detail (HU62)', () => {
    service.submit.mockReturnValue(
      of({
        ...open,
        status: 'GRADED',
        submitted: true,
        correction: 'INMEDIATA',
        grade: 100,
        items: [{ itemVersionId: 7, pointsObtained: 100, pointsPossible: 100 }],
      }),
    );
    const page = render();

    page.answer(7, { value: true });
    page.submit();
    fixture.detectChanges();

    expect(service.saveDraft).toHaveBeenCalledTimes(1);
    expect(service.submit).toHaveBeenCalledWith(ATTEMPT);
    expect(page.submitted()).toBe(true);
    expect(pageText()).toContain('Tu nota: 100,00 / 100');
    const row = (fixture.nativeElement as HTMLElement).querySelector('.result-row');
    expect(row?.querySelector('.statement')?.textContent?.trim()).toBe(
      '1. Java compila a bytecode',
    );
    expect(row?.querySelector('.outcome-label')?.textContent?.trim()).toBe('Correcta');
    expect(row?.querySelector('.points')?.textContent?.trim()).toBe('100,00 / 100,00 pts');

    // Entregado: ya no se guarda nada.
    page.answer(7, { value: false });
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    expect(service.saveDraft).toHaveBeenCalledTimes(1);
  });

  describe('once the deadline passed (DEADLINE_PASSED)', () => {
    beforeEach(() => {
      service.result.mockReturnValue(of({ ...open, status: 'DEADLINE_PASSED' }));
    });

    it('shows it is pending and no longer lets the student answer', () => {
      const page = render();

      expect(page.canAnswer()).toBe(false);
      expect(pageText()).toContain('Pendiente de corrección');
      page.answer(7, { value: true });
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
      expect(service.saveDraft).not.toHaveBeenCalled();
    });

    it('still offers to submit, without saving, so the attempt gets closed', () => {
      service.submit.mockReturnValue(
        of({ ...open, status: 'NO_ANSWERS', submitted: true, correction: 'INMEDIATA' }),
      );
      const page = render();
      expect(pageText()).toContain('Entregar');

      page.confirming.set(true);
      expect(page.confirmMessage()).toContain('antes del plazo');
      page.submit();
      fixture.detectChanges();

      expect(service.saveDraft).not.toHaveBeenCalled();
      expect(service.submit).toHaveBeenCalledWith(ATTEMPT);
      expect(pageText()).toContain('Entregado sin respuestas');
      expect(pageText()).not.toContain('Entregar');
    });
  });

  it('shows the professor is grading and keeps the answers read-only (UNDER_REVIEW)', () => {
    service.result.mockReturnValue(
      of({ ...open, status: 'UNDER_REVIEW', submitted: true, correction: 'DIFERIDA' }),
    );
    const page = render();

    expect(page.canAnswer()).toBe(false);
    expect(pageText()).toContain('En corrección por el profesor');
    expect(pageText()).not.toContain('Tu nota');
  });

  it("explains a 403 as someone else's attempt", () => {
    service.view.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    const page = render();

    expect(page.loadError()).toBe('Este intento no es tuyo.');
  });

  it('shows partial scores without a final grade after a deferred submission (HU33)', () => {
    service.submit.mockReturnValue(
      of({
        ...open,
        status: 'UNDER_REVIEW',
        submitted: true,
        correction: 'DIFERIDA',
        items: [
          { itemVersionId: 7, pointsObtained: 25, pointsPossible: 25 },
          { itemVersionId: 8, pointsObtained: null, pointsPossible: 75 },
        ],
      }),
    );
    const page = render();
    page.submit();
    fixture.detectChanges();

    expect(pageText()).toContain('En corrección');
    expect(pageText()).toContain('Corrección parcial');
    expect(pageText()).toContain('25,00 / 25,00');
    expect(pageText()).toContain('— / 75,00');
    expect(pageText()).not.toContain('Tu nota');
    expect(pageText()).not.toContain('Incorrecta');
    expect(pageText()).not.toContain('Entregar');
    expect(page.canAnswer()).toBe(false);
  });

  it('autosaves multipleAnswers question answers with selectedIndexes in the draft (HU70 #3473)', () => {
    const multipleChoiceView = {
      contenidoId: 'c-2',
      questions: [
        {
          itemVersionId: 42,
          statement: 'Select all functional programming languages',
          type: 'MULTIPLE_CHOICE',
          points: 100,
          payload: {
            options: ['Haskell', 'C', 'Scala'],
            multipleAnswers: true,
          },
        },
      ],
      draft: null,
    };
    service.view.mockReturnValue(of(multipleChoiceView));
    const page = render();

    page.answer(42, { selectedIndexes: [0, 2] });
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);

    expect(service.saveDraft).toHaveBeenCalledTimes(1);
    expect(service.saveDraft).toHaveBeenCalledWith(ATTEMPT, [
      { itemVersionId: 42, response: { selectedIndexes: [0, 2] } },
    ]);
    expect(page.saveState()).toBe('saved');
  });

  it('loads mock questions with multipleAnswers and submits in dev mode (HU70 #3473)', () => {
    const fixture = TestBed.createComponent(AttemptPageComponent);
    fixture.componentRef.setInput('attemptId', 'dev');
    fixture.detectChanges();
    TestBed.tick();
    const page = fixture.componentInstance;

    expect(page.view()?.contenidoId).toBe('dev-content');
    expect(page.view()?.questions[0].payload).toEqual({
      options: ['Java', 'TypeScript', 'Python', 'Go'],
      multipleAnswers: true,
    });
    expect(service.view).not.toHaveBeenCalled();

    page.answer(101, { selectedIndexes: [0, 1] });
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    expect(page.saveState()).toBe('saved');

    page.submit();
    expect(page.submitted()).toBe(true);
    expect(page.result()?.status).toBe('GRADED');
    expect(page.result()?.grade).toBe(100);
    expect(page.result()?.items.length).toBe(2);
  });

  it('shows the points and the grade in the scale of the content (HU71, CA5)', () => {
    service.view.mockReturnValue(of({ ...view, gradeScale: 10 }));
    service.result.mockReturnValue(
      of({
        ...open,
        status: 'GRADED',
        submitted: true,
        correction: 'INMEDIATA',
        grade: 87.55,
        items: [{ itemVersionId: 7, pointsObtained: 87.55, pointsPossible: 100 }],
        gradeScale: 10,
      }),
    );
    render();
    fixture.detectChanges();

    expect(pageText()).toContain('10,00 pts');
    expect(pageText()).toContain('Tu nota: 8,76 / 10');
    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector('.result-row .points')
        ?.textContent?.trim(),
    ).toBe('8,76 / 10,00 pts');
  });
});
