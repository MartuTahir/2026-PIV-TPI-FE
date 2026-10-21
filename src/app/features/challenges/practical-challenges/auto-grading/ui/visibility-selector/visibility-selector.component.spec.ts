import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signalStore } from '@ngrx/signals';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n, spanishSubset } from '../../../../../../core/i18n/i18n-testing';
import { GradingProfile } from '../../data-access/auto-grading.models';
import { TEST_CARD_UID_FACTORY, withTestCards } from '../../data-access/cards/cards.store-slice';
import { VisibilitySelectorComponent } from './visibility-selector.component';

const CardsStore = signalStore(withTestCards(signal<GradingProfile | null>(null).asReadonly()));

/** Wires the selector to the cards slice the way the cards section does. */
@Component({
  standalone: true,
  imports: [VisibilitySelectorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [CardsStore, { provide: TEST_CARD_UID_FACTORY, useValue: (): string => 'uid-1' }],
  template: `
    <app-visibility-selector
      [value]="card().visibility"
      [error]="error()"
      (valueChange)="store.setVisibility(card().uid, $event)"
    />
  `,
})
class HostComponent {
  readonly store = inject(CardsStore);
  readonly error = signal('');
  readonly card = computed(() => this.store.cards()[0]);

  constructor() {
    this.store.addCard('class', 'Prueba 1');
  }
}

describe('VisibilitySelectorComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideFakeI18n(spanishSubset('grading'))],
    });
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  const options = (): HTMLButtonElement[] =>
    Array.from(host.querySelectorAll<HTMLButtonElement>('generic-segmented button'));
  const option = (label: string): HTMLButtonElement => {
    const found = options().find(button => button.textContent?.trim() === label);
    if (!found) {
      throw new Error(`option ${label} not rendered`);
    }
    return found;
  };
  const pressed = (): string[] =>
    options()
      .filter(button => button.getAttribute('aria-pressed') === 'true')
      .map(button => button.textContent?.trim() ?? '');
  const help = (): string =>
    host.querySelector('[data-testid="visibility-help"]')?.textContent?.trim() ?? '';

  it('offers the three options under its label and starts on "Detalle por test"', () => {
    expect(options().map(button => button.textContent?.trim())).toEqual([
      'Detalle por test',
      'Solo estado',
      'Solo puntaje',
    ]);
    expect(host.querySelector('generic-segmented [role="group"]')?.getAttribute('aria-label')).toBe(
      'Qué ve el alumno',
    );
    expect(host.textContent).toContain('Qué ve el alumno');
    expect(fixture.componentInstance.card().visibility).toBe('tests');
    expect(pressed()).toEqual(['Detalle por test']);
    expect(options().every(button => button.type === 'button')).toBe(true);
  });

  it('updates the store with the chosen option', () => {
    option('Solo estado').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.card().visibility).toBe('status');
    expect(pressed()).toEqual(['Solo estado']);

    option('Solo puntaje').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.card().visibility).toBe('score');

    option('Detalle por test').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.card().visibility).toBe('tests');
  });

  it('changes the help text with the option and announces it', () => {
    expect(help()).toBe('El alumno ve el estado de cada test.');
    expect(host.querySelector('[data-testid="visibility-help"]')?.getAttribute('aria-live')).toBe(
      'polite',
    );

    option('Solo estado').click();
    fixture.detectChanges();
    expect(help()).toBe('El alumno ve si la prueba está aprobada y su puntaje, no cada test.');

    option('Solo puntaje').click();
    fixture.detectChanges();
    expect(help()).toBe(
      'El alumno ve solo el puntaje de la prueba: no sabe qué evalúa (tests ocultos).',
    );
  });

  it('shows the server error under the control, after the help text', () => {
    expect(host.querySelector('[data-testid="visibility-error"]')).toBeNull();

    fixture.componentInstance.error.set('Visibilidad no válida. Opciones: tests, status, score.');
    fixture.detectChanges();

    const error = host.querySelector('[data-testid="visibility-error"]');
    expect(error?.textContent?.trim()).toBe(
      'Visibilidad no válida. Opciones: tests, status, score.',
    );
    const segmented = host.querySelector('generic-segmented');
    expect(
      segmented && error
        ? segmented.compareDocumentPosition(error) & Node.DOCUMENT_POSITION_FOLLOWING
        : 0,
    ).toBeTruthy();
  });
});
