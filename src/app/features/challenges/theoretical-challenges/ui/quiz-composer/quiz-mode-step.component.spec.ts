import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { expect } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { GameModeCard } from './quiz-composer.models';
import { QuizModeStepComponent } from './quiz-mode-step.component';

const standard: GameModeCard = {
  value: 'STANDARD',
  title: 'Clásico',
  description: 'Una pregunta tras otra.',
  image: 'standard.png',
  disabled: false,
};
const wizard: GameModeCard = {
  value: 'WIZARD',
  title: 'Mago',
  description: 'Hechizos y efectos.',
  image: 'wizard.png',
  disabled: false,
};

@Component({
  imports: [QuizModeStepComponent],
  template: `
    <app-quiz-mode-step
      [cards]="cards()"
      [value]="value()"
      (valueChange)="value.set($event)"
      (continued)="continues = continues + 1"
    />
  `,
})
class HostComponent {
  readonly cards = signal<readonly GameModeCard[]>([standard, wizard]);
  readonly value = signal<string>('STANDARD');
  continues = 0;
}

describe('QuizModeStepComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let element: HTMLElement;

  const card = (mode: string): HTMLButtonElement =>
    element.querySelector<HTMLButtonElement>(`[data-mode="${mode}"]`)!;
  const press = (target: HTMLElement, key: string): void => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  it('shows the cards as a radio group with the chosen one checked', () => {
    expect(element.querySelector('[role="radiogroup"]')).not.toBeNull();
    expect(element.querySelectorAll('button[role="radio"]').length).toBe(2);
    expect(card('STANDARD').getAttribute('aria-checked')).toBe('true');
    expect(card('WIZARD').getAttribute('aria-checked')).toBe('false');
  });

  it('builds the cards with the UI kit button, not a native radio', () => {
    expect(element.querySelector('input[type="radio"]')).toBeNull();
    expect(card('STANDARD').classList).toContain('tpi-btn');
    expect(card('STANDARD').classList).toContain('mode-card');
  });

  it('chooses a mode on click', () => {
    card('WIZARD').click();
    fixture.detectChanges();

    expect(host.value()).toBe('WIZARD');
    expect(card('WIZARD').getAttribute('aria-checked')).toBe('true');
  });

  it('gives the Tab stop only to the chosen card', () => {
    expect(card('STANDARD').tabIndex).toBe(0);
    expect(card('WIZARD').tabIndex).toBe(-1);
  });

  it('moves the choice and the focus with the arrows, wrapping around', () => {
    card('STANDARD').focus();

    press(card('STANDARD'), 'ArrowRight');
    expect(host.value()).toBe('WIZARD');
    expect(document.activeElement).toBe(card('WIZARD'));

    press(card('WIZARD'), 'ArrowDown');
    expect(host.value()).toBe('STANDARD');

    press(card('STANDARD'), 'ArrowLeft');
    expect(host.value()).toBe('WIZARD');

    press(card('WIZARD'), 'ArrowUp');
    expect(host.value()).toBe('STANDARD');
  });

  it('leaves the other keys alone', () => {
    press(card('STANDARD'), 'Enter');

    expect(host.value()).toBe('STANDARD');
  });

  describe('with a card coming soon', () => {
    beforeEach(() => {
      host.cards.set([standard, { ...wizard, disabled: true }]);
      fixture.detectChanges();
    });

    it('disables it and marks it as coming soon', () => {
      expect(card('WIZARD').disabled).toBe(true);
      expect(card('WIZARD').querySelector('.mode-soon')).not.toBeNull();
    });

    it('skips it with the arrows', () => {
      press(card('STANDARD'), 'ArrowRight');

      expect(host.value()).toBe('STANDARD');
    });

    it('gives the Tab stop to the first enabled card when the chosen one is not enabled', () => {
      host.value.set('WIZARD');
      fixture.detectChanges();

      expect(card('STANDARD').tabIndex).toBe(0);
    });
  });

  it('goes on to the questions with "Continuar"', () => {
    element.querySelector<HTMLElement>('.mode-step-actions generic-button button')!.click();

    expect(host.continues).toBe(1);
  });
});
