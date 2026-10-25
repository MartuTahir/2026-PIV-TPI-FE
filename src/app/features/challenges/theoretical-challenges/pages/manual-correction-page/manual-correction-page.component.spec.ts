import { provideSpanishI18n, spanishI18n } from '../../../../../core/i18n/i18n-testing';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericInput, GenericDrawer, GenericTextarea } from '@2026-p4-fe/ui';

import {
  ApiError,
  ProblemDetails,
  problemTypeSlug,
} from '../../../../../core/models/problem-details.model';
import { CORRECTION_EXPIRED_MESSAGE } from '../../data-access/correction-deadline';
import {
  CorrectionHistoryEntry,
  PendingByContent,
  PendingCorrection,
} from '../../data-access/manual-correction.models';
import {
  CORRECTION_HISTORY_AVAILABLE,
  ManualCorrectionService,
} from '../../data-access/manual-correction.service';
import {
  gradeError,
  reasonError,
  ManualCorrectionPageComponent,
} from './manual-correction-page.component';

const answer = (overrides: Partial<PendingCorrection> = {}): PendingCorrection => ({
  correctionId: 'corr-1',
  contentId: 'content-1',
  statement: 'Explique la herencia',
  instructions: 'Maximo 10 lineas',
  rubric: 'Menciona polimorfismo',
  points: 25,
  answer: 'La herencia permite\nreusar comportamiento',
  gradeScale: 100,
  dueSoon: false,
  ...overrides,
});

describe('ManualCorrectionPageComponent', () => {
  const pendingValue = signal<PendingCorrection[] | undefined>(undefined);
  const pendingLoading = signal(false);
  const pendingError = signal<Error | undefined>(undefined);
  const countValue = signal<PendingByContent[] | undefined>(undefined);

  const service = {
    pending: { value: pendingValue, isLoading: pendingLoading, error: pendingError },
    pendingByContent: { value: countValue },
    settle: vi.fn(),
    history: vi.fn(),
    reload: vi.fn(),
  };

  const render = (): ComponentFixture<ManualCorrectionPageComponent> => {
    const fixture = TestBed.createComponent(ManualCorrectionPageComponent);
    fixture.detectChanges();
    return fixture;
  };

  const text = (fixture: ComponentFixture<ManualCorrectionPageComponent>): string =>
    (fixture.nativeElement as HTMLElement).textContent ?? '';

  const typeGrade = (
    fixture: ComponentFixture<ManualCorrectionPageComponent>,
    value: string,
  ): void => {
    const input = fixture.debugElement.query(By.directive(GenericInput))
      .componentInstance as GenericInput;
    input.value.set(value);
    fixture.detectChanges();
  };

  const typeReason = (
    fixture: ComponentFixture<ManualCorrectionPageComponent>,
    value: string,
  ): void => {
    const textarea = fixture.debugElement.query(By.directive(GenericTextarea))
      ?.componentInstance as GenericTextarea | undefined;
    if (textarea) {
      textarea.value.set(value);
      fixture.detectChanges();
    }
  };

  const clickSettle = (fixture: ComponentFixture<ManualCorrectionPageComponent>): void => {
    const button = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll('generic-button'),
    ].find(element => element.textContent?.includes('Asentar nota')) as HTMLElement;
    button.dispatchEvent(new Event('click'));
    fixture.detectChanges();
  };

  /** Permite activar el historial explícitamente en los casos del drawer. */
  const enableHistory = (): void => {
    TestBed.overrideProvider(CORRECTION_HISTORY_AVAILABLE, { useValue: true });
  };

  const clickHistory = (fixture: ComponentFixture<ManualCorrectionPageComponent>): void => {
    const button = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll('generic-button'),
    ].find(element => element.textContent?.includes('Historial')) as HTMLElement;
    button?.dispatchEvent(new Event('click'));
    fixture.detectChanges();
  };

  beforeEach(() => {
    pendingValue.set(undefined);
    pendingLoading.set(false);
    pendingError.set(undefined);
    countValue.set(undefined);
    service.settle.mockReset();
    service.history.mockReset();
    service.reload.mockReset();

    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: ManualCorrectionService, useValue: service },
      ],
    });
  });

  it('HU36 CA1: shows each pending answer with its statement, instructions, rubric and full answer', () => {
    pendingValue.set([answer(), answer({ correctionId: 'corr-2', statement: 'Defina interfaz' })]);
    countValue.set([
      { contentId: 'content-1', pending: 1, nextDueAt: null },
      { contentId: 'content-2', pending: 1, nextDueAt: null },
    ]);

    const fixture = render();
    const cards = (fixture.nativeElement as HTMLElement).querySelectorAll('[data-correction]');

    expect(cards.length).toBe(2);
    expect(cards[0]?.textContent).toContain('Explique la herencia');
    expect(cards[1]?.textContent).toContain('Defina interfaz');
    expect(text(fixture)).toContain('Maximo 10 lineas');
    expect(text(fixture)).toContain('Menciona polimorfismo');
    expect(text(fixture)).toContain('La herencia permite\nreusar comportamiento');
    expect(text(fixture)).toContain('2 respuestas en 2 cuestionarios');
  });

  it('shows the professor the code the question asked about, to grade the answer', () => {
    pendingValue.set([answer({ statement: '¿Qué imprime?\n\n```java\nprint(6);\n```' })]);

    const fixture = render();
    const card = (fixture.nativeElement as HTMLElement).querySelector('[data-correction]');

    expect(card?.querySelector('generic-code-block')).not.toBeNull();
    expect(card?.textContent).not.toContain('```');
  });

  it('HU56: never shows who wrote the answer, even if the response carried it', () => {
    const leaked = {
      ...answer(),
      studentId: 'alumno-secreto-42',
      studentName: 'Ada Lovelace',
      attemptId: 'intento-99',
    } as PendingCorrection;
    pendingValue.set([leaked]);

    const fixture = render();
    const html = (fixture.nativeElement as HTMLElement).innerHTML;

    expect(html).not.toContain('alumno-secreto-42');
    expect(html).not.toContain('Ada Lovelace');
    expect(html).not.toContain('intento-99');
    expect(text(fixture)).toContain('No se muestra quién las escribió');
  });

  it('shows an empty state when there is nothing to grade', () => {
    pendingValue.set([]);

    const fixture = render();

    expect(text(fixture)).toContain('No tenés respuestas para corregir');
  });

  it('keeps the theoretical menu by default and hides it when mounted from a course', () => {
    pendingValue.set([]);

    const fixture = render();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-theory-nav')).not.toBeNull();

    fixture.componentRef.setInput('showTheoryNav', false);
    fixture.detectChanges();
    expect(host.querySelector('app-theory-nav')).toBeNull();
    expect(text(fixture)).toContain('No tenés respuestas para corregir');
  });

  it('HU36 CA2: settles the typed grade and reloads the queue', () => {
    pendingValue.set([answer()]);
    service.settle.mockReturnValue(
      of({ correctionId: 'corr-1', pointsObtained: 17.5, challengeGraded: true }),
    );

    const fixture = render();
    typeGrade(fixture, '17,5');
    clickSettle(fixture);

    expect(service.settle).toHaveBeenCalledWith('corr-1', 17.5);
    expect(service.reload).toHaveBeenCalled();
    expect(text(fixture)).toContain('la nota del desafío ya quedó calculada');
  });

  it('HU36 CA2: says the challenge grade waits while other open answers remain', () => {
    pendingValue.set([answer()]);
    service.settle.mockReturnValue(
      of({ correctionId: 'corr-1', pointsObtained: 10, challengeGraded: false }),
    );

    const fixture = render();
    typeGrade(fixture, '10');
    clickSettle(fixture);

    expect(text(fixture)).toContain('la nota del desafío se calcula con la última');
  });

  it('HU71: with scale 10 shows the maximum in that scale and sends the grade out of 100', () => {
    pendingValue.set([answer({ points: 25, gradeScale: 10 })]);
    service.settle.mockReturnValue(
      of({ correctionId: 'corr-1', pointsObtained: 22.5, challengeGraded: true }),
    );

    const fixture = render();
    expect(text(fixture)).toContain('Vale 2,50 / 10');
    typeGrade(fixture, '2,25');
    clickSettle(fixture);

    expect(service.settle).toHaveBeenCalledWith('corr-1', 22.5);
  });

  it('HU71: with scale 10 a 33,34-point question tops at 3,33, the same maximum the card shows', () => {
    pendingValue.set([answer({ points: 33.34, gradeScale: 10 })]);
    service.settle.mockReturnValue(
      of({ correctionId: 'corr-1', pointsObtained: 33.3, challengeGraded: true }),
    );

    const fixture = render();
    expect(text(fixture)).toContain('Vale 3,33 / 10');
    typeGrade(fixture, '3,33');
    clickSettle(fixture);

    expect(service.settle).toHaveBeenCalledWith('corr-1', 33.3);
  });

  it('rejects an out-of-range grade on screen and sends nothing', () => {
    pendingValue.set([answer()]);

    const fixture = render();
    typeGrade(fixture, '30');
    clickSettle(fixture);

    expect(service.settle).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('La nota tiene que estar entre 0 y 25,00.');
  });

  it("HU36 CA3: a 403 for someone else's content shows localized copy, not the service message (UUID-014)", () => {
    pendingValue.set([answer()]);
    service.settle.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 403,
            error: { message: 'la correccion es de un contenido ajeno' },
          }),
      ),
    );

    const fixture = render();
    typeGrade(fixture, '10');
    clickSettle(fixture);

    expect(text(fixture)).toContain('Esa respuesta ya no está en tu cola');
    expect(text(fixture)).toContain(
      'Esta respuesta ya no se puede corregir: salió de tu cola y la nota no se guardó.',
    );
    expect(text(fixture)).not.toContain('la correccion es de un contenido ajeno');
    expect(service.reload).toHaveBeenCalled();
  });

  it('shows the stale callout for a 409 the interceptor wrapped in an ApiError, never its detail', () => {
    pendingValue.set([answer()]);
    const body: ProblemDetails = {
      type: 'https://tpi.utn.frc/errors/conflict',
      title: 'Conflict',
      status: 409,
      detail: 'la correccion ya fue asentada por otro docente',
      instance: '/theoretical-challenge/corrections/c-1',
      requestId: 'r1',
    };
    service.settle.mockReturnValue(throwError(() => new ApiError(body, problemTypeSlug(body))));

    const fixture = render();
    typeGrade(fixture, '10');
    clickSettle(fixture);

    expect(text(fixture)).toContain('Esa respuesta ya no está en tu cola');
    expect(text(fixture)).not.toContain('No se pudo asentar la nota.');
    expect(text(fixture)).not.toContain('la correccion ya fue asentada');
    expect(service.reload).toHaveBeenCalled();
  });

  it('shows the settle failure for a generic ApiError, never its detail', () => {
    pendingValue.set([answer()]);
    const body: ProblemDetails = {
      type: 'about:blank',
      title: 'Internal Server Error',
      status: 500,
      detail: 'NullPointerException at CorrectionService',
      instance: '/theoretical-challenge/corrections/c-1',
      requestId: 'r1',
    };
    service.settle.mockReturnValue(throwError(() => new ApiError(body, problemTypeSlug(body))));

    const fixture = render();
    typeGrade(fixture, '10');
    clickSettle(fixture);

    expect(text(fixture)).toContain('No se pudo asentar la nota.');
    expect(text(fixture)).not.toContain('NullPointerException');
  });

  it('HU82 CA4: marks the answers that are due soon with text, not only color', () => {
    pendingValue.set([
      answer({ correctionId: 'soon', dueSoon: true }),
      answer({ correctionId: 'later', statement: 'Defina interfaz' }),
    ]);

    const fixture = render();
    const cards = (fixture.nativeElement as HTMLElement).querySelectorAll('[data-correction]');

    expect(cards[0]?.textContent).toContain('Vence pronto');
    expect(cards[1]?.textContent).not.toContain('Vence pronto');
  });

  it('HU82 CA4: tells when the closest correction expires, from the counts by content', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-11T12:00:00Z'));
    try {
      pendingValue.set([answer()]);
      countValue.set([
        { contentId: 'content-1', pending: 1, nextDueAt: '2026-10-12T17:00:00Z' },
        { contentId: 'content-2', pending: 3, nextDueAt: '2026-10-11T17:00:00Z' },
      ]);

      const fixture = render();

      expect(text(fixture)).toContain('La próxima corrección vence en 5 h');
    } finally {
      vi.useRealTimers();
    }
  });

  it('HU82 CA4: says nothing about deadlines when no content has one', () => {
    pendingValue.set([answer()]);
    countValue.set([{ contentId: 'content-1', pending: 1, nextDueAt: null }]);

    expect(text(render())).not.toContain('La próxima corrección vence');
  });

  it('HU82 CA7: a grade sent after the deadline is explained as an alert and the queue reloads', () => {
    pendingValue.set([answer()]);
    service.settle.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: CORRECTION_EXPIRED_MESSAGE },
          }),
      ),
    );

    const fixture = render();
    typeGrade(fixture, '10');
    clickSettle(fixture);

    expect(text(fixture)).toContain('Venció el plazo de corrección');
    expect(text(fixture)).not.toContain('Esa respuesta ya no está en tu cola');
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')).not.toBeNull();
    expect(service.reload).toHaveBeenCalled();
  });

  it('keeps a 400 from the service under the answer, without reloading (UUID-014)', () => {
    pendingValue.set([answer()]);
    service.settle.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { message: 'la nota tiene que estar entre 0 y 25.00' },
          }),
      ),
    );

    const fixture = render();
    typeGrade(fixture, '10');
    clickSettle(fixture);

    // The backend message classifies the failure; the copy under the answer is localized.
    expect(text(fixture)).toContain('No se pudo asentar la nota.');
    expect(text(fixture)).not.toContain('la nota tiene que estar entre 0 y 25.00');
    expect(service.reload).not.toHaveBeenCalled();
  });

  it('HU34 CA1: renders settled badge and reason textarea when the grade was already settled', () => {
    pendingValue.set([answer({ currentScore: 60, points: 100, gradeScale: 100 })]);

    const fixture = render();

    expect(text(fixture)).toContain('Nota previa: 60,00');
    const textarea = fixture.debugElement.query(By.directive(GenericTextarea));
    expect(textarea).not.toBeNull();
  });

  it('HU34 CA1: does not render reason textarea on a first correction without settled grade', () => {
    pendingValue.set([answer({ currentScore: null })]);

    const fixture = render();

    const textarea = fixture.debugElement.query(By.directive(GenericTextarea));
    expect(textarea).toBeNull();
  });

  it('HU34 CA2 (Escenario 2): blocks submission and shows error on reason field when modifying settled grade without reason', () => {
    pendingValue.set([answer({ currentScore: 60, points: 100, gradeScale: 100 })]);

    const fixture = render();
    typeGrade(fixture, '75');
    clickSettle(fixture);

    expect(service.settle).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('Escribí el motivo de la modificación.');
  });

  it('HU34 CA2: blocks submission when reason is shorter than 10 characters', () => {
    pendingValue.set([answer({ currentScore: 60, points: 100, gradeScale: 100 })]);

    const fixture = render();
    typeGrade(fixture, '75');
    typeReason(fixture, 'corto');
    clickSettle(fixture);

    expect(service.settle).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('El motivo tiene que tener al menos 10 caracteres.');
  });

  it('HU34 CA1 (Escenario 1): submits grade and reason when modifying an already settled grade', () => {
    pendingValue.set([answer({ currentScore: 60, points: 100, gradeScale: 100 })]);
    service.settle.mockReturnValue(
      of({ correctionId: 'corr-1', pointsObtained: 75, challengeGraded: true }),
    );

    const fixture = render();
    typeGrade(fixture, '75');
    typeReason(fixture, 'se contempló el desarrollo del punto 3');
    clickSettle(fixture);

    expect(service.settle).toHaveBeenCalledWith(
      'corr-1',
      75,
      'se contempló el desarrollo del punto 3',
    );
    expect(service.reload).toHaveBeenCalled();
  });

  it('HU34 CA2: sets localized copy on the reason control when the server rejects the reason (UUID-014)', () => {
    pendingValue.set([answer({ currentScore: 60, points: 100, gradeScale: 100 })]);
    service.settle.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { message: 'El motivo es obligatorio al modificar una nota' },
          }),
      ),
    );

    const fixture = render();
    typeGrade(fixture, '75');
    typeReason(fixture, 'motivo valido de prueba');
    clickSettle(fixture);

    const textarea = fixture.debugElement.query(By.directive(GenericTextarea))
      ?.componentInstance as GenericTextarea;
    expect(textarea.error()).toBe(
      'El servidor rechazó el motivo. Revisá el texto e intentá de nuevo.',
    );
  });

  it('HU34: permite desactivar el historial explícitamente', () => {
    TestBed.overrideProvider(CORRECTION_HISTORY_AVAILABLE, { useValue: false });
    pendingValue.set([answer()]);

    const fixture = render();
    clickHistory(fixture);

    expect(text(fixture)).not.toContain('Historial');
    expect(service.history).not.toHaveBeenCalled();
    expect(fixture.debugElement.query(By.directive(GenericDrawer))).toBeNull();
  });

  it('muestra el historial por defecto', () => {
    pendingValue.set([answer()]);
    expect(text(render())).toContain('Historial');
  });

  it('HU34 (Task #4802): opens drawer and fetches history when clicking Historial', () => {
    pendingValue.set([answer()]);
    const historyEntries: CorrectionHistoryEntry[] = [
      {
        correctionId: 'corr-1',
        previousScore: null,
        newScore: 60,
        reason: null,
        professorId: 'prof-1',
        createdAt: '2026-10-04T12:00:00Z',
      },
      {
        correctionId: 'corr-1',
        previousScore: 60,
        newScore: 75,
        reason: 'se contempló el punto 3',
        professorId: 'prof-1',
        createdAt: '2026-10-05T14:30:00Z',
      },
    ];
    service.history.mockReturnValue(of(historyEntries));

    enableHistory();
    const fixture = render();
    clickHistory(fixture);

    expect(service.history).toHaveBeenCalledWith('corr-1');
    const modal = fixture.debugElement.query(By.directive(GenericDrawer));
    expect(modal).not.toBeNull();
    expect(text(fixture)).toContain('Historial auditado de corrección');
    expect(text(fixture)).toContain('Primera corrección');
    expect(text(fixture)).toContain('60,00');
    expect(text(fixture)).toContain('75,00');
    expect(text(fixture)).toContain('se contempló el punto 3');
  });

  it('HU34 (Task #4802): shows empty state when correction has no history records', () => {
    pendingValue.set([answer()]);
    service.history.mockReturnValue(of([]));

    enableHistory();
    const fixture = render();
    clickHistory(fixture);

    expect(text(fixture)).toContain('Sin historial registrado');
  });

  it('HU34 (Task #4802): shows error callout when history fetch fails', () => {
    pendingValue.set([answer()]);
    service.history.mockReturnValue(throwError(() => new Error('Network error')));

    enableHistory();
    const fixture = render();
    clickHistory(fixture);

    expect(text(fixture)).toContain('No se pudo cargar el historial de esta corrección.');
  });

  it('HU34 (Task #4802): closes drawer when close button is clicked', () => {
    pendingValue.set([answer()]);
    service.history.mockReturnValue(of([]));

    enableHistory();
    const fixture = render();
    clickHistory(fixture);

    expect(fixture.debugElement.query(By.directive(GenericDrawer))).not.toBeNull();

    const closeBtn = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll('generic-button'),
    ].find(element => element.textContent?.includes('Cerrar')) as HTMLElement;
    closeBtn?.dispatchEvent(new Event('click'));
    fixture.detectChanges();

    expect(fixture.debugElement.query(By.directive(GenericDrawer))).toBeNull();
  });
});

const i18n = spanishI18n();

describe('gradeError', () => {
  it('accepts 0, the maximum and a comma as decimal separator', () => {
    expect(gradeError(i18n, '0', answer())).toBeNull();
    expect(gradeError(i18n, '25', answer())).toBeNull();
    expect(gradeError(i18n, '12,75', answer())).toBeNull();
  });

  it('rejects empty, negative, non numeric, above the maximum and more than 2 decimals', () => {
    expect(gradeError(i18n, ' ', answer())).toBe('Escribí la nota.');
    expect(gradeError(i18n, '-1', answer())).toContain('entre 0 y 25');
    expect(gradeError(i18n, 'abc', answer())).toContain('entre 0 y 25');
    expect(gradeError(i18n, '25.01', answer())).toContain('entre 0 y 25');
    expect(gradeError(i18n, '1.234', answer())).toBe('Usá hasta 2 decimales.');
  });
});

describe('reasonError (HU34)', () => {
  it('allows empty reason when grade is not previously settled', () => {
    expect(reasonError(i18n, '', false)).toBeNull();
    expect(reasonError(i18n, null, false)).toBeNull();
    expect(reasonError(i18n, '   ', false)).toBeNull();
  });

  it('requires reason when grade is already settled', () => {
    expect(reasonError(i18n, '', true)).toBe('Escribí el motivo de la modificación.');
    expect(reasonError(i18n, '   ', true)).toBe('Escribí el motivo de la modificación.');
  });

  it('requires at least 10 characters', () => {
    expect(reasonError(i18n, 'cambio', true)).toBe(
      'El motivo tiene que tener al menos 10 caracteres.',
    );
  });

  it('rejects meaningless punctuation only reason', () => {
    expect(reasonError(i18n, '..........', true)).toBe(
      'Escribí un motivo válido con una explicación clara.',
    );
  });

  it('accepts valid reason with letters and 10+ characters', () => {
    expect(reasonError(i18n, 'se contempló el desarrollo del punto 3', true)).toBeNull();
  });
});
