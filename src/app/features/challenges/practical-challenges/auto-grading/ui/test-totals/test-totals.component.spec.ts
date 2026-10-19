import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericTooltip } from '@2026-p4-fe/ui';
import { beforeEach, describe, expect, it } from 'vitest';

import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { provideFakeI18n, spanishSubset } from '../../../../../../core/i18n/i18n-testing';
import { TestCard } from '../../data-access/cards/test-card.model';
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
      providers: [provideFakeI18n(spanishSubset('autoGrading'))],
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

  it('changes the summary text with the points status', () => {
    render([card(1, 50, ['a', 'b']), card(2, 40)]);
    expect(summary()).toBe('Pruebas: 2 · Métodos: 3 de 500 · Puntaje: 90 de 100 (faltan 10)');

    render([card(1, 60), card(2, 40)]);
    expect(summary()).toContain('(completo)');

    render([card(1, 80), card(2, 40)]);
    expect(summary()).toContain('(se pasa por 20)');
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

  it('warns that the overlaps are not validated until the Sandbox validates', () => {
    render([card(1, 100)]);

    const callout = host.querySelector('generic-callout');
    expect(callout?.textContent).toContain('Solapamientos sin validar');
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
