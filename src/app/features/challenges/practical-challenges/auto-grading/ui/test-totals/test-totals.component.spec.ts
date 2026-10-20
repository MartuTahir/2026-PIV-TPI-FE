import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericTooltip } from '@2026-p4-fe/ui';
import { beforeEach, describe, expect, it } from 'vitest';

import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { provideFakeI18n, spanishSubset } from '../../../../../../core/i18n/i18n-testing';
import { TestCard } from '../../data-access/cards/test-card.model';
import {
  GradingValidationErrorKind,
  ServerFieldError,
} from '../../data-access/validation/grading-validation.models';
import { GradingValidationStatus } from '../../data-access/validation/grading-validation.store-slice';
import { provideLangTaggedI18n } from '../../testing/lang-tagged-i18n';
import { TestTotalsComponent } from './test-totals.component';

/**
 * Builds a methods card worth `points`.
 * @param index position, used for unique ids
 * @param points points of the card
 * @param methods selected methods
 * @returns a complete test card
 */
function card(index: number, points: number | null, methods: string[] = ['testOne']): TestCard {
  return {
    uid: `uid-${index}`,
    typeId: 'methods',
    name: `Prueba ${index}`,
    id: `prueba-${index}`,
    idEdited: false,
    points,
    scoring: 'proportional',
    visibility: 'tests',
    className: `ar.edu.utn.Class${index}`,
    methods,
    collapsed: false,
  };
}

describe('TestTotalsComponent', () => {
  let fixture: ComponentFixture<TestTotalsComponent>;
  let host: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TestTotalsComponent],
      providers: [provideFakeI18n(spanishSubset('autoGrading', 'grading'))],
    });
    fixture = TestBed.createComponent(TestTotalsComponent);
    host = fixture.nativeElement as HTMLElement;
  });

  function render(cards: TestCard[]): void {
    fixture.componentRef.setInput('cards', cards);
    fixture.detectChanges();
  }

  const summary = (): string =>
    host.querySelector('[data-testid="totals-summary"]')?.textContent?.trim() ?? '';
  const splitButton = (): HTMLButtonElement | null =>
    host.querySelector<HTMLButtonElement>('[data-testid="split-evenly"] button');

  it('changes the summary text with the points status (90, 99, 100, 101, 120, and empty/non-numeric)', () => {
    render([card(1, 50, ['a', 'b']), card(2, 40)]);
    expect(summary()).toBe(
      'Pruebas: 2 · Métodos: 3 de 500 · Las pruebas suman 90 puntos. Sumá 10 puntos para poder guardar.',
    );

    render([card(1, 60), card(2, 40)]);
    expect(summary()).toBe('Pruebas: 2 · Métodos: 2 de 500 · Las pruebas suman 100 puntos.');

    render([card(1, 59), card(2, 40)]);
    expect(summary()).toBe(
      'Pruebas: 2 · Métodos: 2 de 500 · Las pruebas suman 99 puntos. Sumá 1 punto para poder guardar.',
    );

    render([card(1, 61), card(2, 40)]);
    expect(summary()).toBe(
      'Pruebas: 2 · Métodos: 2 de 500 · Las pruebas suman 101 puntos. Reducí 1 punto para poder guardar.',
    );

    render([card(1, 80), card(2, 40)]);
    expect(summary()).toBe(
      'Pruebas: 2 · Métodos: 2 de 500 · Las pruebas suman 120 puntos. Reducí 20 puntos para poder guardar.',
    );

    render([card(1, null), card(2, NaN)]);
    expect(summary()).toBe(
      'Pruebas: 2 · Métodos: 2 de 500 · Las pruebas suman 0 puntos. Sumá 100 puntos para poder guardar.',
    );
  });

  it('renders split points as a secondary action', () => {
    render([card(1, 50), card(2, 50)]);
    const splitBtn = host.querySelector('[data-testid="split-evenly"]');
    expect(
      splitBtn?.getAttribute('ng-reflect-variant') ?? splitBtn?.getAttribute('variant'),
    ).toMatch(/secondary/);
  });

  it('disables the split button with 0 cards and says why', () => {
    render([]);

    expect(splitButton()?.disabled).toBe(true);
    expect(fixture.componentInstance.splitDisabledReason()).toContain(
      'Agregá al menos una prueba para repartir los puntos.',
    );
    expect(host.querySelector('generic-tooltip button[disabled]')).not.toBeNull();
  });

  it('disables the split button with 101 cards and says why', () => {
    render(Array.from({ length: 101 }, (_, index) => card(index, null)));

    expect(splitButton()?.disabled).toBe(true);
    expect(fixture.componentInstance.splitDisabledReason()).toContain(
      'Máximo 100 pruebas (cada una vale al menos 1 punto)',
    );
  });

  it('keeps the tooltip disabled while the split is possible, so it never shows an empty bubble', () => {
    render([card(1, 10), card(2, null)]);

    const tooltip = fixture.debugElement
      .query(By.directive(GenericTooltip))
      .injector.get(GenericTooltip);
    expect(fixture.componentInstance.splitDisabledReason()).toBe('');
    expect(tooltip.disabled()).toBe(true);
  });

  it('enables the tooltip with the reason when the split is not possible', () => {
    render([]);

    const tooltip = fixture.debugElement
      .query(By.directive(GenericTooltip))
      .injector.get(GenericTooltip);
    expect(tooltip.disabled()).toBe(false);
    expect(tooltip.text()).toContain('Agregá al menos una prueba');
  });

  it('emits the even split when the button is pressed', () => {
    const emitted: number[][] = [];
    fixture.componentInstance.split.subscribe(points => emitted.push(points));
    render([card(1, 10), card(2, null), card(3, 90)]);

    splitButton()?.click();

    expect(splitButton()?.disabled).toBe(false);
    expect(emitted).toEqual([[34, 33, 33]]);
  });

  it('shows a text error when the methods exceed the Sandbox cap', () => {
    const methods = Array.from({ length: 100 }, (_, index) => `m${index}`);
    render(Array.from({ length: 6 }, (_, index) => card(index, 10, methods)));

    expect(host.textContent).toContain('Hay más de 500 métodos en total.');
  });

  const overlaps = (): string =>
    host.querySelector('[data-testid="totals-overlaps"]')?.textContent?.trim() ?? '';
  const validateButton = (): HTMLButtonElement | null =>
    host.querySelector<HTMLButtonElement>('[data-testid="validate"] button');
  const validationStatus = (): string =>
    host.querySelector('[data-testid="validation-status"]')?.textContent?.trim() ?? '';

  function renderValidation(options: {
    status: GradingValidationStatus;
    errorKind?: GradingValidationErrorKind | null;
    serverErrors?: ServerFieldError[];
    overlapCount?: number;
    errorCount?: number;
  }): void {
    fixture.componentRef.setInput('cards', [card(1, 90)]);
    fixture.componentRef.setInput('validationStatus', options.status);
    fixture.componentRef.setInput('validationErrorKind', options.errorKind ?? null);
    fixture.componentRef.setInput('serverErrors', options.serverErrors ?? []);
    fixture.componentRef.setInput('overlapCount', options.overlapCount ?? 0);
    fixture.componentRef.setInput('errorCount', options.errorCount ?? 0);
    fixture.detectChanges();
  }

  it('says the overlaps are not validated before validating, with no fixed callout', () => {
    renderValidation({ status: 'idle' });

    expect(overlaps()).toBe('Solapamientos: sin validar');
    expect(host.querySelector('generic-callout')).toBeNull();
  });

  it('says there are no overlaps when the configuration is valid', () => {
    renderValidation({ status: 'valid' });

    expect(overlaps()).toBe('Solapamientos: ninguno');
    expect(validationStatus()).toBe('El Sandbox validó la configuración: no tiene errores.');
  });

  it('counts the OVERLAP errors when the configuration is invalid', () => {
    renderValidation({ status: 'invalid', overlapCount: 2, errorCount: 3 });

    expect(overlaps()).toBe('Solapamientos: 2');
    expect(validationStatus()).toBe('El Sandbox encontró 3 errores en la configuración.');
  });

  it('shows the POINTS_SUM error under the counters with its expected and actual points', () => {
    renderValidation({
      status: 'invalid',
      errorCount: 1,
      serverErrors: [
        {
          field: 'suites',
          rule: 'POINTS_SUM',
          params: { expected: 100, actual: 90 },
          target: { kind: 'totals' },
        },
      ],
    });

    const errors = host.querySelector('[data-testid="totals-server-errors"]');
    expect(errors?.textContent).toContain('Los puntos suman 90 y tienen que sumar 100.');
  });

  it('emits validate from the secondary "Validar" button', () => {
    let validations = 0;
    fixture.componentInstance.validate.subscribe(() => validations++);
    renderValidation({ status: 'idle' });

    validateButton()?.click();

    expect(validateButton()?.textContent?.trim()).toBe('Validar');
    expect(validations).toBe(1);
  });

  it('disables the button and changes its label while validating', () => {
    renderValidation({ status: 'validating' });

    expect(validateButton()?.disabled).toBe(true);
    expect(validateButton()?.textContent?.trim()).toBe('Validando…');
  });

  it.each([
    ['badRequest', 'La solicitud no es válida'],
    ['forbidden', 'No tenés permiso para validar la corrección'],
    ['unavailable', 'No se pudo validar; reintentá'],
  ] as const)('explains a %s failure and keeps the button enabled', (errorKind, text) => {
    renderValidation({ status: 'error', errorKind });

    expect(host.querySelector('[data-testid="validation-error"]')?.textContent).toContain(text);
    expect(validateButton()?.disabled).toBe(false);
  });
});

describe('TestTotalsComponent when the language changes', () => {
  it('rewrites the summary and the split reason in the new language', async () => {
    TestBed.configureTestingModule({
      imports: [TestTotalsComponent],
      providers: [provideLangTaggedI18n()],
    });
    const fixture = TestBed.createComponent(TestTotalsComponent);
    fixture.detectChanges();

    await TestBed.inject(I18nPort).setLang('en');
    fixture.detectChanges();

    const totals = fixture.componentInstance;
    expect(totals.summary()).toMatch(/^\[en\] Pruebas: 0/);
    expect(totals.splitDisabledReason()).toMatch(/^\[en\] /);
    const summary = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="totals-summary"]',
    );
    expect(summary?.textContent).toContain('[en] Pruebas: 0');
  });
});
