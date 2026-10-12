import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { QuizModeStepComponent } from './quiz-mode-step.component';

describe('QuizModeStepComponent', () => {
  let fixture: ComponentFixture<QuizModeStepComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(QuizModeStepComponent);
    fixture.componentRef.setInput('navigationOptions', [
      { value: 'FREE', label: 'Libre' },
      { value: 'FORWARD_ONLY', label: 'Solo avanzar' },
    ]);
    fixture.componentRef.setInput('navigationHint', 'Puede volver a preguntas anteriores.');
    fixture.componentRef.setInput('levelKindOptions', [{ value: 'WALKWAY', label: 'Pasarela' }]);
    host = fixture.nativeElement as HTMLElement;
  });

  it('offers the mode and the navigation, with the hint of the navigation picked', () => {
    fixture.detectChanges();

    expect(host.querySelector('app-presentation-mode-picker')).not.toBeNull();
    expect(host.textContent).toContain('Navegación');
    expect(host.textContent).toContain('Puede volver a preguntas anteriores.');
  });

  it('adds the level and the world notice only in the arcade mode', () => {
    fixture.detectChanges();
    expect(host.textContent).not.toContain('Forma del nivel');

    fixture.componentInstance.presentationMode.set('ARCADE');
    fixture.detectChanges();

    expect(host.textContent).toContain('Forma del nivel');
    expect(host.textContent).toContain('El escenario lo pone el mundo del roadmap');
  });

  it('leaves the step name to the stepper and the explanations to the choices', () => {
    fixture.detectChanges();

    expect(host.textContent).not.toContain('Modo de juego y navegación');
    expect(host.textContent).not.toContain('Elegí cómo lo ve el alumno');
    expect(host.textContent).not.toContain('Cambia solo cómo lo ve el alumno');
    // The radio group keeps its name for screen readers.
    expect(host.querySelector('fieldset legend')?.textContent).toContain('Modo de juego');
    expect(host.querySelector('fieldset legend')?.classList.contains('visually-hidden')).toBe(true);
  });

  it('says nothing about the questions, which have a step of their own', () => {
    fixture.componentInstance.presentationMode.set('ARCADE');
    fixture.detectChanges();

    expect(host.textContent).not.toContain('respuestas abiertas');
  });
});
