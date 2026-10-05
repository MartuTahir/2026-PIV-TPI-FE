import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericInput } from '@2026-p4-fe/ui';

import { PendingByContent, PendingCorrection } from '../../data-access/manual-correction.models';
import { ManualCorrectionService } from '../../data-access/manual-correction.service';
import { gradeError, ManualCorrectionPageComponent } from './manual-correction-page.component';

const answer = (overrides: Partial<PendingCorrection> = {}): PendingCorrection => ({
  correctionId: 'corr-1',
  contentId: 'content-1',
  statement: 'Explique la herencia',
  instructions: 'Maximo 10 lineas',
  rubric: 'Menciona polimorfismo',
  points: 25,
  answer: 'La herencia permite\nreusar comportamiento',
  gradeScale: 100,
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

  const clickSettle = (fixture: ComponentFixture<ManualCorrectionPageComponent>): void => {
    const button = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll('generic-button'),
    ].find(element => element.textContent?.includes('Asentar nota')) as HTMLElement;
    button.dispatchEvent(new Event('click'));
    fixture.detectChanges();
  };

  beforeEach(() => {
    pendingValue.set(undefined);
    pendingLoading.set(false);
    pendingError.set(undefined);
    countValue.set(undefined);
    service.settle.mockReset();
    service.reload.mockReset();

    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ManualCorrectionService, useValue: service }],
    });
  });

  it('HU36 CA1: shows each pending answer with its statement, instructions, rubric and full answer', () => {
    pendingValue.set([answer(), answer({ correctionId: 'corr-2', statement: 'Defina interfaz' })]);
    countValue.set([
      { contentId: 'content-1', pending: 1 },
      { contentId: 'content-2', pending: 1 },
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

  it("HU36 CA3: a 403 for someone else's content shows the service message and reloads", () => {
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
    expect(text(fixture)).toContain('la correccion es de un contenido ajeno');
    expect(service.reload).toHaveBeenCalled();
  });

  it('keeps a 400 from the service under the answer, without reloading', () => {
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

    expect(text(fixture)).toContain('la nota tiene que estar entre 0 y 25.00');
    expect(service.reload).not.toHaveBeenCalled();
  });
});

describe('gradeError', () => {
  it('accepts 0, the maximum and a comma as decimal separator', () => {
    expect(gradeError('0', answer())).toBeNull();
    expect(gradeError('25', answer())).toBeNull();
    expect(gradeError('12,75', answer())).toBeNull();
  });

  it('rejects empty, negative, non numeric, above the maximum and more than 2 decimals', () => {
    expect(gradeError(' ', answer())).toBe('Escribí la nota.');
    expect(gradeError('-1', answer())).toContain('entre 0 y 25');
    expect(gradeError('abc', answer())).toContain('entre 0 y 25');
    expect(gradeError('25.01', answer())).toContain('entre 0 y 25');
    expect(gradeError('1.234', answer())).toBe('Usá hasta 2 decimales.');
  });
});
