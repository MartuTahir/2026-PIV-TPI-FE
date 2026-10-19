import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { provideFakeI18n, spanishSubset } from '../../../../../../core/i18n/i18n-testing';
import { CardErrors } from '../../data-access/cards/card-validation';
import { TestCardMove, TestCardPatch } from '../../data-access/cards/cards.store-slice';
import { TestCard } from '../../data-access/cards/test-card.model';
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
      providers: [provideFakeI18n(spanishSubset('autoGrading'))],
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
    } = {},
  ): void {
    fixture.componentRef.setInput('card', { ...CARD, ...options.card });
    fixture.componentRef.setInput('position', options.position ?? 1);
    fixture.componentRef.setInput('total', options.total ?? 1);
    fixture.componentRef.setInput('typeLabel', 'Métodos específicos');
    fixture.componentRef.setInput('errors', options.errors ?? {});
    fixture.componentRef.setInput('treeStatus', 'manual');
    fixture.componentRef.setInput('classes', []);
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

  it('shows the local errors as text under their fields', () => {
    render({ errors: { name: 'required', points: 'notInteger', id: 'duplicate' } });

    expect(host.textContent).toContain('Escribí un nombre.');
    expect(host.textContent).toContain('El puntaje tiene que ser un número entero.');
    expect(host.textContent).toContain('Ya hay otra prueba con este ID.');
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
