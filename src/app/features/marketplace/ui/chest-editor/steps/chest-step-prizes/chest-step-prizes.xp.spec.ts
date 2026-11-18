import { DebugElement } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { GenericItemIcon, GenericSelect } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { CHEST_COIN_PRIZES_ENABLED } from '../../../../data-access/chest-coin-prizes.flag';
import {
  ChestEditorFormValue,
  MAX_CHEST_PRIZES,
  emptyChestEditorForm,
} from '../../../../data-access/chest-editor-form';
import { CHEST_XP_PRIZES_ENABLED } from '../../../../data-access/chest-xp-prizes.flag';
import { ChestStepPrizesComponent, ChestXpPrizeChoice } from './chest-step-prizes.component';

/** The "XP" card of the prizes step (DEC-033), behind `chestXpPrizesEnabled`. */
describe('ChestStepPrizesComponent XP prizes', () => {
  let fixture: ComponentFixture<ChestStepPrizesComponent>;
  let added: ChestXpPrizeChoice[];

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const card = (): HTMLElement | null => host().querySelector('.xp-card');
  const amountInput = (): HTMLInputElement =>
    host().querySelector<HTMLInputElement>('.xp-amount input')!;
  const addButton = (): HTMLButtonElement =>
    host().querySelector<HTMLButtonElement>('.xp-card generic-button button')!;
  const raritySelect = (): DebugElement =>
    fixture.debugElement.query(By.css('.xp-card')).query(By.directive(GenericSelect));
  const form = (overrides: Partial<ChestEditorFormValue> = {}): ChestEditorFormValue => ({
    ...emptyChestEditorForm(),
    name: 'Cofre',
    coinPrice: '100',
    ...overrides,
  });

  function render(enabled: boolean, value: ChestEditorFormValue = form(), frozen = false): void {
    TestBed.configureTestingModule({
      imports: [ChestStepPrizesComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: CHEST_COIN_PRIZES_ENABLED, useValue: false },
        { provide: CHEST_XP_PRIZES_ENABLED, useValue: enabled },
      ],
    });
    fixture = TestBed.createComponent(ChestStepPrizesComponent);
    added = [];
    fixture.componentInstance.xpPrizeAdded.subscribe(choice => added.push(choice));
    fixture.componentRef.setInput('form', value);
    fixture.componentRef.setInput('isFrozen', frozen);
    fixture.detectChanges();
  }

  function type(value: string): void {
    amountInput().value = value;
    amountInput().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function pick(rarity: string): void {
    raritySelect().triggerEventHandler('valueChange', rarity);
    fixture.detectChanges();
  }

  function add(): void {
    addButton().click();
    fixture.detectChanges();
  }

  afterEach(() => TestBed.resetTestingModule());

  it('has no XP card with the flag off', () => {
    render(false);

    expect(card()).toBeNull();
  });

  it('has no XP card in a chest whose prizes are fixed', () => {
    render(true, form(), true);

    expect(card()).toBeNull();
  });

  it('offers XP with its sprite even when the course has no offer to give', () => {
    render(true);

    expect(card()!.textContent).toContain('XP');
    expect(card()!.textContent).toContain('No desbloquea nodos ni cuenta para la racha.');
    expect(host().textContent).toContain('El curso no tiene ofertas para dar como premio');
    expect(amountInput().maxLength).toBe(6);
    const icon = fixture.debugElement.query(By.css('.xp-card')).query(By.directive(GenericItemIcon))
      .componentInstance as GenericItemIcon;
    expect(icon.kind()).toBe('xp');
  });

  it('offers the four rarities with none picked, since XP has no suggestion', () => {
    render(true);
    const select = raritySelect().componentInstance as GenericSelect;

    expect(select.options().map(option => option.label)).toEqual([
      'Común',
      'Rara',
      'Épica',
      'Legendaria',
    ]);
    expect(select.value()).toBe('');
  });

  it('adds the amount in the picked rarity and clears both fields', () => {
    render(true);
    type('1500');
    pick('EPIC');
    add();

    expect(added).toEqual([{ amount: 1500, rarity: 'EPIC' }]);
    expect(amountInput().value).toBe('');
    expect((raritySelect().componentInstance as GenericSelect).value()).toBe('');
  });

  it('does not add without a rarity and says why', () => {
    render(true);
    type('300');
    add();

    expect(added).toEqual([]);
    expect(card()!.textContent).toContain('Elegí la rareza: el XP no tiene una sugerida.');
  });

  it('does not add an invalid amount and says why', () => {
    render(true);
    pick('RARE');
    add();

    expect(added).toEqual([]);
    expect(card()!.textContent).toContain('Ingresá un número entero de 1 a 999.999.');

    type('0');
    add();
    expect(added).toEqual([]);
  });

  it('disables "Agregar XP" when the chest is full', () => {
    const prizes = Array.from({ length: MAX_CHEST_PRIZES }, (_, i) => ({
      id: i + 1,
      sourceOfferId: i + 1,
      rarity: 'COMMON' as const,
    }));
    render(true, form({ prizes }));

    expect(addButton().disabled).toBe(true);
  });
});
