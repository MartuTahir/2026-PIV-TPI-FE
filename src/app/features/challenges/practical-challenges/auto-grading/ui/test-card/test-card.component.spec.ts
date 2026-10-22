import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { provideFakeI18n, spanishSubset } from '../../../../../../core/i18n/i18n-testing';
import { CardErrors } from '../../data-access/cards/card-validation';
import { TestCardMove, TestCardPatch } from '../../data-access/cards/cards.store-slice';
import { TestCard } from '../../data-access/cards/test-card.model';
import {
  CardServerErrorField,
  ServerFieldError,
} from '../../data-access/validation/grading-validation.models';
import { provideLangTaggedI18n } from '../../testing/lang-tagged-i18n';
import { TestCardComponent } from './test-card.component';

const CARD: TestCard = {
  uid: 'uid-1',
  typeId: 'methods',
  name: 'Casos base',
  id: 'casos-base',
  idEdited: false,
  points: 30,
  scoring: 'proportional',
  visibility: 'tests',
  className: 'ar.edu.utn.FooTest',
  methods: ['testUno'],
  collapsed: false,
};

describe('TestCardComponent', () => {
  let fixture: ComponentFixture<TestCardComponent>;
  let host: HTMLElement;
  let patches: TestCardPatch[];
  let moves: TestCardMove[];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TestCardComponent],
      providers: [provideFakeI18n(spanishSubset('autoGrading', 'grading', 'core.helpHint'))],
    });
    fixture = TestBed.createComponent(TestCardComponent);
    host = fixture.nativeElement as HTMLElement;
    patches = [];
    moves = [];
    fixture.componentInstance.patch.subscribe(patch => patches.push(patch));
    fixture.componentInstance.move.subscribe(direction => moves.push(direction));
  });

  function render(
    options: {
      card?: Partial<TestCard>;
      position?: number;
      total?: number;
      errors?: CardErrors;
      allTouched?: boolean;
    } = {},
  ): void {
    fixture.componentRef.setInput('card', { ...CARD, ...options.card });
    fixture.componentRef.setInput('position', options.position ?? 1);
    fixture.componentRef.setInput('total', options.total ?? 1);
    fixture.componentRef.setInput('typeLabel', 'Métodos específicos');
    fixture.componentRef.setInput('errors', options.errors ?? {});
    fixture.componentRef.setInput('treeStatus', 'manual');
    fixture.componentRef.setInput('classes', []);
    fixture.componentRef.setInput('allTouched', options.allTouched ?? false);
    fixture.detectChanges();
  }

  const button = (testId: string): HTMLButtonElement | null =>
    host.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
  const inputByLabel = (label: string): HTMLInputElement | null => {
    const field = Array.from(host.querySelectorAll('generic-input')).find(
      element => element.querySelector('label')?.textContent?.trim() === label,
    );
    return field?.querySelector('input') ?? null;
  };

  it('shows the local errors as text under their fields when touched', () => {
    render({
      errors: { name: 'required', points: 'notInteger', id: 'duplicate' },
      allTouched: true,
    });

    expect(host.textContent).toContain('Escribí un nombre.');
    expect(host.textContent).toContain('El puntaje tiene que ser un número entero.');
    expect(host.textContent).toContain('Ya hay otra prueba con este ID.');
  });

  it('does not show required errors prematurely on a fresh untouched card and keeps emphasis="none"', () => {
    render({
      card: { name: 'Prueba 1', id: 'prueba-1', points: null, className: '', methods: [] },
      errors: { points: 'required' },
    });

    const cardElement = host.querySelector('generic-card');
    expect(
      cardElement?.getAttribute('emphasis') ?? cardElement?.getAttribute('ng-reflect-emphasis'),
    ).toBe('none');
    expect(host.textContent).not.toContain('Escribí un puntaje.');
    expect(host.textContent).not.toContain('Elegí una clase.');
  });

  it('reveals a required error when the field is blurred', () => {
    render({
      card: { points: null },
      errors: { points: 'required' },
    });
    expect(host.textContent).not.toContain('Indicá el puntaje.');

    const pointsInput = inputByLabel('Puntaje');
    pointsInput?.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    fixture.detectChanges();

    expect(host.textContent).toContain('Indicá el puntaje.');
  });

  it('reveals all required errors when allTouched is true', () => {
    render({
      card: { name: '', id: '', points: null },
      errors: { name: 'required', id: 'required', points: 'required' },
      allTouched: true,
    });

    expect(host.textContent).toContain('Escribí un nombre.');
    expect(host.textContent).toContain('Escribí un ID.');
    expect(host.textContent).toContain('Indicá el puntaje.');
  });

  it('shows the type not available error', () => {
    render({ errors: { typeId: 'unavailable' } });

    expect(host.textContent).toContain('Tipo no disponible');
  });

  it('disables "Subir" on the first card and "Bajar" on the last one', () => {
    render({ position: 1, total: 3 });
    expect(button('move-up')?.disabled).toBe(true);
    expect(button('move-down')?.disabled).toBe(false);

    render({ position: 3, total: 3 });
    expect(button('move-up')?.disabled).toBe(false);
    expect(button('move-down')?.disabled).toBe(true);
  });

  it('shows the error count as text in the collapsed header', () => {
    render({
      card: { collapsed: true },
      position: 2,
      total: 3,
      errors: { name: 'required', points: 'min' },
    });

    const header = host.querySelector('.test-card-header')?.textContent ?? '';
    expect(header).toContain('Prueba 2 de 3: Casos base');
    expect(header).toContain('Métodos específicos');
    expect(header).toContain('30 pts');
    expect(header).toContain('2 errores');
    expect(inputByLabel('Nombre')).toBeNull();
  });

  it('counts the class and method errors too', () => {
    render({ card: { collapsed: true, className: '', methods: [] } });

    expect(host.querySelector('.test-card-header')?.textContent).toContain('2 errores');
  });

  it('emits the typed name and the parsed points', () => {
    render();

    const name = inputByLabel('Nombre');
    const points = inputByLabel('Puntaje');
    if (!name || !points) {
      throw new Error('fields not rendered');
    }
    name.value = 'Árboles';
    name.dispatchEvent(new Event('input'));
    points.value = '2.5';
    points.dispatchEvent(new Event('input'));
    points.value = '';
    points.dispatchEvent(new Event('input'));

    expect(patches).toEqual([{ name: 'Árboles' }, { points: 2.5 }, { points: null }]);
  });

  it('emits the move direction from the buttons', () => {
    render({ position: 2, total: 3 });

    button('move-up')?.click();
    button('move-down')?.click();

    expect(moves).toEqual(['up', 'down']);
  });

  function serverError(field: CardServerErrorField, rule: string, params = {}): ServerFieldError {
    return {
      field: `suites[0].${field}`,
      rule,
      params,
      target: { kind: 'card', cardUid: CARD.uid, field },
    };
  }

  it('shows a Sandbox error under its field when the field has no local error', () => {
    fixture.componentRef.setInput('serverErrors', [
      serverError('id', 'DUPLICATE_ID', { otherSuiteIndex: 1 }),
    ]);
    render();

    expect(host.textContent).toContain('El id ya lo usa la prueba 2.');
  });

  it('shows the local error instead of the Sandbox one on the same field', () => {
    fixture.componentRef.setInput('serverErrors', [
      serverError('id', 'DUPLICATE_ID', { otherSuiteIndex: 1 }),
    ]);
    render({ errors: { id: 'required' }, allTouched: true });

    expect(host.textContent).toContain('Escribí un ID.');
    expect(host.textContent).not.toContain('El id ya lo usa la prueba 2.');
  });

  it('shows an overlap under the class selector, naming the other test', () => {
    fixture.componentRef.setInput('serverErrors', [
      serverError('classes', 'OVERLAP', { otherSuiteIndex: 0 }),
    ]);
    render({ position: 2, total: 2 });

    expect(host.querySelector('app-class-methods-selector')?.textContent).toContain(
      'Se solapa con la prueba 1',
    );
  });

  it('shows the visibility selector on the card value and emits the chosen visibility', () => {
    const chosen: string[] = [];
    fixture.componentInstance.visibilityChange.subscribe(value => chosen.push(value));
    render({ card: { visibility: 'status' } });

    const radios = Array.from(
      host.querySelectorAll<HTMLInputElement>('app-visibility-selector input[type="radio"]'),
    );
    expect(radios.filter(radio => radio.checked).map(radio => radio.value)).toEqual(['status']);
    expect(radios.map(radio => radio.name)).toEqual(Array(3).fill('test-card-uid-1-visibility'));

    radios[2].click();

    expect(chosen).toEqual(['score']);
    expect(patches).toEqual([]);
  });

  it('puts the ID and scoring helps beside their fields, keeping each field name', () => {
    render();

    const triggers = Array.from(
      host.querySelectorAll<HTMLButtonElement>('.test-card-fields app-help-hint button'),
    );
    expect(triggers.map(trigger => trigger.getAttribute('aria-label'))).toEqual([
      'Ayuda: ID',
      'Ayuda: Modo de puntaje',
    ]);
    for (const trigger of triggers) {
      expect(trigger.closest('label, h1, h2, h3, h4, h5, h6')).toBeNull();
      expect(trigger.closest('app-help-hint')?.classList).toContain('field-help-slot');
    }
    const fieldOf = (trigger: HTMLButtonElement): Element | null | undefined =>
      trigger.closest('.field-with-help')?.querySelector('generic-input, generic-select');
    expect(fieldOf(triggers[0])?.querySelector('label')?.textContent?.trim()).toBe('ID');
    expect(fieldOf(triggers[1])?.querySelector('label')?.textContent?.trim()).toBe(
      'Modo de puntaje',
    );
    expect(inputByLabel('ID')).not.toBeNull();
    const scoringLabel = Array.from(host.querySelectorAll('generic-select label')).map(label =>
      label.textContent?.trim(),
    );
    expect(scoringLabel).toContain('Modo de puntaje');
  });

  it('places the visibility field at the end of the card, after the class and methods', () => {
    render();

    const body = host.querySelector('.test-card-body');
    const tags = Array.from(body?.children ?? []).map(child => child.tagName.toLowerCase());
    expect(tags.slice(-2)).toEqual(['app-class-methods-selector', 'app-visibility-selector']);
    expect(tags.indexOf('app-visibility-selector')).toBeGreaterThan(
      tags.findIndex(tag => tag === 'div'),
    );
  });

  it('shows the Sandbox visibility error under the visibility selector', () => {
    fixture.componentRef.setInput('serverErrors', [
      serverError('visibility', 'UNKNOWN_VISIBILITY', { allowed: ['tests', 'status', 'score'] }),
    ]);
    render();

    expect(
      host.querySelector('app-visibility-selector generic-radio-group .tpi-err')?.textContent,
    ).toContain('Visibilidad no válida. Opciones: tests, status, score.');
    expect(host.querySelector('[data-testid="card-server-errors"]')).toBeNull();
  });

  it('shows the chosen visibility as text on a collapsed card unless it is per-test detail', () => {
    render({ card: { collapsed: true, visibility: 'score' } });
    expect(host.querySelector('[data-testid="visibility-summary"]')?.textContent?.trim()).toBe(
      'Visibilidad: solo puntaje',
    );

    render({ card: { collapsed: true, visibility: 'status' } });
    expect(host.querySelector('[data-testid="visibility-summary"]')?.textContent?.trim()).toBe(
      'Visibilidad: solo estado',
    );

    render({ card: { collapsed: true, visibility: 'tests' } });
    expect(host.querySelector('[data-testid="visibility-summary"]')).toBeNull();

    render({ card: { collapsed: false, visibility: 'score' } });
    expect(host.querySelector('[data-testid="visibility-summary"]')).toBeNull();
  });

  it('shows the card-level Sandbox errors with their path', () => {
    fixture.componentRef.setInput('serverErrors', [
      { ...serverError('card', 'UNKNOWN_KEY'), field: 'suites[0].weight' },
    ]);
    render();

    const cardErrors = host.querySelector('[data-testid="card-server-errors"]');
    expect(cardErrors?.textContent).toContain('suites[0].weight');
    expect(cardErrors?.textContent).toContain('El Sandbox no reconoce esta clave.');
  });

  it('counts the Sandbox errors in the collapsed header, once per shown error', () => {
    fixture.componentRef.setInput('serverErrors', [
      serverError('points', 'NON_POSITIVE', { min: 1 }),
      serverError('card', 'UNKNOWN_KEY'),
      serverError('name', 'REQUIRED'),
    ]);
    render({ card: { collapsed: true }, errors: { name: 'required' } });

    expect(host.querySelector('.test-card-header')?.textContent).toContain('3 errores');
  });
});

describe('TestCardComponent when the language changes', () => {
  it('rewrites every text it builds in the new language', async () => {
    TestBed.configureTestingModule({
      imports: [TestCardComponent],
      providers: [provideLangTaggedI18n()],
    });
    const fixture = TestBed.createComponent(TestCardComponent);
    fixture.componentRef.setInput('card', { ...CARD, points: null });
    fixture.componentRef.setInput('errors', { points: 'required', typeId: 'unavailable' });
    fixture.componentRef.setInput('allTouched', true);
    fixture.detectChanges();

    await TestBed.inject(I18nPort).setLang('en');
    fixture.detectChanges();

    const card = fixture.componentInstance;
    const texts = [
      card.header(),
      card.typeText(),
      card.pointsText(),
      card.errorCountText(),
      card.pointsError(),
      ...card.scoringOptions().map(option => option.label),
      ...card.menuItems().map(item => item.label),
    ];
    expect(texts.filter(text => !text.startsWith('[en] '))).toEqual([]);
    const title = (fixture.nativeElement as HTMLElement).querySelector('generic-title');
    expect(title?.textContent?.trim()).toBe('[en] Prueba 1 de 1: Casos base');
  });
});
