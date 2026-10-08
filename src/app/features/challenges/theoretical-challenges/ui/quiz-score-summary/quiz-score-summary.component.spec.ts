import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { QuizScoreSummaryComponent } from './quiz-score-summary.component';

describe('QuizScoreSummaryComponent', () => {
  let fixture: ComponentFixture<QuizScoreSummaryComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(QuizScoreSummaryComponent);
    fixture.componentRef.setInput('totalLabel', '7');
    fixture.componentRef.setInput('fullScoreLabel', '10');
    fixture.componentRef.setInput('total', 700);
    fixture.componentRef.setInput('fullScore', 1000);
    fixture.componentRef.setInput('tone', 'secondary');
    host = fixture.nativeElement as HTMLElement;
  });

  function buttons(): HTMLButtonElement[] {
    return Array.from(host.querySelectorAll('button'));
  }

  it('shows the total against the full score and why saving is blocked', () => {
    fixture.componentRef.setInput('disabledReason', 'Falta el puntaje');
    fixture.detectChanges();

    expect(host.querySelector('.score-copy strong')?.textContent?.trim()).toBe('7 / 10');
    expect(host.querySelector('.score-status')?.textContent?.trim()).toBe('Falta el puntaje');
  });

  it('shows the save error when there is one', () => {
    fixture.componentRef.setInput('submitError', 'No se pudo guardar');
    fixture.detectChanges();

    expect(host.querySelector('generic-callout')?.textContent).toContain('No se pudo guardar');
  });

  it('disables the actions it cannot run and emits the ones it can', () => {
    let distributed = 0;
    let saved = 0;
    fixture.componentInstance.distribute.subscribe(() => distributed++);
    fixture.componentInstance.save.subscribe(() => saved++);
    fixture.componentRef.setInput('canDistribute', true);
    fixture.detectChanges();

    const [distribute, save] = buttons();
    expect(save.disabled).toBe(true);
    distribute.click();
    expect(distributed).toBe(1);

    fixture.componentRef.setInput('canSave', true);
    fixture.detectChanges();
    buttons()[1].click();
    expect(saved).toBe(1);
  });
});
