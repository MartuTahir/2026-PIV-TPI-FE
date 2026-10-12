import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { QuizReviewStepComponent } from './quiz-review-step.component';

describe('QuizReviewStepComponent', () => {
  let fixture: ComponentFixture<QuizReviewStepComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(QuizReviewStepComponent);
    fixture.componentRef.setInput('modeLabel', 'Arcade');
    fixture.componentRef.setInput('navigationLabel', 'Solo avanzar');
    fixture.componentRef.setInput('levelLabel', 'Pasarela');
    fixture.componentRef.setInput('scaleLabel', '0 a 10');
    fixture.componentRef.setInput('totalLabel', '10');
    fixture.componentRef.setInput('fullScoreLabel', '10');
    fixture.componentRef.setInput('questions', [
      {
        key: 'bank-10',
        position: 1,
        statement: '¿Cuál es la complejidad de la búsqueda binaria?',
        typeLabel: 'Opción múltiple',
        points: '10',
      },
    ]);
    host = fixture.nativeElement as HTMLElement;
  });

  it('sums up the mode, the questions and the score in read-only form', () => {
    fixture.detectChanges();

    expect(host.textContent).toContain('Arcade');
    expect(host.textContent).toContain('Solo avanzar');
    expect(host.textContent).toContain('Pasarela');
    expect(host.textContent).toContain('0 a 10');
    expect(host.textContent).toContain('¿Cuál es la complejidad de la búsqueda binaria?');
    expect(host.querySelector('generic-input, input, select')).toBeNull();
  });

  it('leaves the level out of a classic quiz', () => {
    fixture.componentRef.setInput('modeLabel', 'Clásico');
    fixture.componentRef.setInput('levelLabel', null);
    fixture.detectChanges();

    expect(host.textContent).not.toContain('Forma del nivel');
  });

  it('links each section to the step that edits it', () => {
    const edited: number[] = [];
    fixture.componentInstance.editStep.subscribe(step => edited.push(step));
    fixture.detectChanges();

    for (const step of [0, 1, 2]) {
      host.querySelector<HTMLButtonElement>(`[data-edit-step="${step}"] button`)!.click();
    }

    expect(edited).toEqual([0, 1, 2]);
  });

  it('says why the quiz cannot be saved yet, and why the last save failed', () => {
    fixture.componentRef.setInput('blockedReason', 'Faltan 2 puntos para llegar a 10.');
    fixture.componentRef.setInput('submitError', 'No se pudo guardar');
    fixture.detectChanges();

    expect(host.textContent).toContain('Faltan 2 puntos para llegar a 10.');
    expect(host.textContent).toContain('No se pudo guardar');
  });
});
