import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { StudentAttemptService } from '../../data-access/student-attempt.service';
import { AUTOSAVE_DELAY_MS, AttemptPageComponent } from './attempt-page.component';

describe('AttemptPageComponent', () => {
  const ATTEMPT = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
  const open = {
    attemptId: ATTEMPT,
    submitted: false,
    correction: null,
    grade: null,
    submittedAt: null,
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

  const render = (): AttemptPageComponent => {
    const fixture = TestBed.createComponent(AttemptPageComponent);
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

  it('flushes the pending answer before submitting, then shows the grade (HU62)', () => {
    service.submit.mockReturnValue(
      of({ ...open, submitted: true, correction: 'INMEDIATA', grade: 100 }),
    );
    const page = render();

    page.answer(7, { value: true });
    page.submit();

    expect(service.saveDraft).toHaveBeenCalledTimes(1);
    expect(service.submit).toHaveBeenCalledWith(ATTEMPT);
    expect(page.submitted()).toBe(true);
    expect(page.gradeLabel()).toBe('100,00');

    // Entregado: ya no se guarda nada.
    page.answer(7, { value: false });
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    expect(service.saveDraft).toHaveBeenCalledTimes(1);
  });

  it("explains a 403 as someone else's attempt", () => {
    service.view.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    const page = render();

    expect(page.loadError()).toBe('Este intento no es tuyo.');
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
    expect(page.result()?.grade).toBe(100);
  });
});
