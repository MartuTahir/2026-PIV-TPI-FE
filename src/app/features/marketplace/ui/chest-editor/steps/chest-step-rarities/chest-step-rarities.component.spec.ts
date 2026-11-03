import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { CdkDragDrop } from '@angular/cdk/drag-drop';
import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import {
  ChestEditorFormValue,
  ChestEditorPrize,
  emptyChestEditorForm,
} from '../../../../data-access/chest-editor-form';
import { ChestEditorPrizeItem } from '../../../../data-access/chest-editor-prizes';
import {
  ChestRarityPrizeRow,
  chestRaritiesView,
} from '../../../../data-access/chest-editor-rarities';
import { ChestRarity } from '../../../../data-access/chest.models';
import { ChestStepRaritiesComponent } from './chest-step-rarities.component';

function prize(
  id: number,
  rarity: ChestRarity,
  overrides: Partial<ChestEditorPrize> = {},
): ChestEditorPrize {
  return {
    id,
    sourceOfferId: id,
    rarity,
    suggestedRarity: rarity,
    isCustomRarity: false,
    ...overrides,
  };
}

function item(value: ChestEditorPrize): ChestEditorPrizeItem {
  return {
    id: value.id,
    sourceOfferId: value.sourceOfferId,
    name: `Escudo ${value.id}`,
    kind: 'shield',
    icon: { shape: 1, variant: 'default' },
    rarity: value.rarity,
    blockedReason: null,
  };
}

describe('ChestStepRaritiesComponent (#14155)', () => {
  let fixture: ComponentFixture<ChestStepRaritiesComponent>;
  let form: ChestEditorFormValue;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => (host().textContent ?? '').replace(/\s+/g, ' ');
  const flush = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  /** Renders `value`, and applies every change the step emits, as the editor does. */
  const render = (value: ChestEditorFormValue, frozen = false): void => {
    form = value;
    fixture.componentRef.setInput('form', form);
    fixture.componentRef.setInput(
      'view',
      chestRaritiesView(form, form.prizes.map(item), new Map()),
    );
    fixture.componentRef.setInput('isFrozen', frozen);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChestStepRaritiesComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(ChestStepRaritiesComponent);
    fixture.componentInstance.formChange.subscribe(changes => render({ ...form, ...changes }));
  });

  const start = (): ChestEditorFormValue => ({
    ...emptyChestEditorForm(),
    name: 'Cofre',
    coinPrice: '100',
    prizes: [prize(1, 'COMMON'), prize(2, 'COMMON'), prize(3, 'RARE')],
  });

  const moveButton = (prizeId: number, step: -1 | 1): HTMLButtonElement =>
    host().querySelector<HTMLButtonElement>(
      `[data-prize="${prizeId}"] [data-move="${step}"] button`,
    )!;

  it('disables the arrow that would leave the rarities, at each end', () => {
    render({
      ...start(),
      prizes: [prize(1, 'COMMON'), prize(2, 'LEGENDARY')],
    });

    expect(moveButton(1, -1).disabled).toBe(true);
    expect(moveButton(1, 1).disabled).toBe(false);
    expect(moveButton(1, 1).getAttribute('aria-label')).toBe('Subir Escudo 1 a Rara');
    expect(moveButton(2, 1).disabled).toBe(true);
    expect(moveButton(2, -1).getAttribute('aria-label')).toBe('Bajar Escudo 2 a Épica');
  });

  it('moves with the keyboard, keeps the focus on the same arrow and says where it went', async () => {
    render(start());

    moveButton(1, 1).click();
    await flush();

    expect(form.prizes[0]).toMatchObject({ rarity: 'RARE', isCustomRarity: true });
    expect(document.activeElement).toBe(moveButton(1, 1));
    // Rare has 2 prizes and Common 1: 60 / 85 and 25 / 85 / 2.
    expect(host().querySelector('[role="status"]')!.textContent).toContain(
      'Escudo 1 pasó a Rara: 14,71 %.',
    );
  });

  it('moves the focus to the other arrow when the prize reaches the last rarity', async () => {
    render({ ...start(), prizes: [prize(1, 'EPIC')] });

    moveButton(1, 1).click();
    await flush();

    expect(form.prizes[0].rarity).toBe('LEGENDARY');
    expect(document.activeElement).toBe(moveButton(1, -1));
  });

  it('puts one prize back in its suggestion and shows where it was suggested', async () => {
    render({
      ...start(),
      prizes: [prize(1, 'EPIC', { suggestedRarity: 'COMMON', isCustomRarity: true })],
    });
    expect(text()).toContain('Elegida · sugerida: Común');

    host()
      .querySelector<HTMLButtonElement>(
        '[aria-label="Volver Escudo 1 a su rareza sugerida, Común"]',
      )!
      .click();
    await flush();

    expect(form.prizes[0]).toMatchObject({ rarity: 'COMMON', isCustomRarity: false });
    expect(text()).toContain('Sugerida');
  });

  it('drops a dragged prize in another column, and ignores a drop in its own column', () => {
    render(start());
    const step = fixture.componentInstance as unknown as {
      dropped(event: CdkDragDrop<ChestRarity, ChestRarity, ChestRarityPrizeRow>): void;
    };
    const row = chestRaritiesView(form, form.prizes.map(item), new Map()).columns[0].rows[0];
    const list = (rarity: ChestRarity): { data: ChestRarity } => ({ data: rarity });

    step.dropped({
      item: { data: row },
      container: list('COMMON'),
      previousContainer: list('COMMON'),
    } as unknown as CdkDragDrop<ChestRarity, ChestRarity, ChestRarityPrizeRow>);
    expect(form.prizes[0].rarity).toBe('COMMON');

    const epic = list('EPIC');
    step.dropped({
      item: { data: row },
      container: epic,
      previousContainer: list('COMMON'),
    } as unknown as CdkDragDrop<ChestRarity, ChestRarity, ChestRarityPrizeRow>);
    expect(form.prizes[0]).toMatchObject({ rarity: 'EPIC', isCustomRarity: true });
    expect(form.prizes.map(p => p.id)).toEqual([1, 2, 3]);
  });

  it('names each weight field by its rarity for a screen reader', () => {
    render(start());

    const names = Array.from(host().querySelectorAll<HTMLInputElement>('.column-weight input')).map(
      input => input.labels?.[0]?.textContent?.trim(),
    );

    expect(names).toEqual(['Peso de Común', 'Peso de Rara', 'Peso de Épica', 'Peso de Legendaria']);
  });

  it('shows a weight error once the field loses the focus, not while typing', () => {
    render(start());
    const field = host().querySelectorAll<HTMLElement>('.column-weight generic-input')[1];
    const input = field.querySelector('input')!;

    input.value = '';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(form.rarityWeights.rare).toBe('');
    expect(text()).not.toContain('Ingresá un número entero de 0 a 1000.');

    field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    fixture.detectChanges();
    expect(text()).toContain('Ingresá un número entero de 0 a 1000.');
  });

  it('says when a rarity with weight has no prizes and when one with prizes has weight 0', () => {
    render({ ...start(), rarityWeights: { common: '60', rare: '0', epic: '12', legendary: '3' } });

    const columns = host().querySelectorAll<HTMLElement>('.column');
    expect(columns[1].textContent).toContain('Peso 0 · no sale en el sorteo');
    expect(columns[1].textContent).toContain('0 %');
    expect(columns[2].textContent).toContain('Sin premios: este peso no entra en el sorteo');
  });

  it('shows the error of a chest that cannot be drawn only after "Siguiente"', () => {
    render({ ...start(), rarityWeights: { common: '0', rare: '0', epic: '12', legendary: '3' } });
    expect(host().querySelector('[data-step-error]')).toBeNull();

    fixture.componentRef.setInput('touched', true);
    fixture.detectChanges();

    expect(host().querySelector('[data-step-error]')!.textContent).toContain(
      'Ninguna rareza con premios tiene peso',
    );
    expect(text()).toContain('—');
  });

  it('offers "Volver a lo sugerido" only while a prize is out of its suggestion', async () => {
    render(start());
    expect(text()).not.toContain('Volver a lo sugerido');

    moveButton(2, 1).click();
    await flush();
    const resuggest = Array.from(host().querySelectorAll('.step-tools generic-button')).find(
      button => button.textContent?.includes('Volver a lo sugerido'),
    )!;
    resuggest.querySelector('button')!.click();
    await flush();

    expect(form.prizes.every(p => !p.isCustomRarity)).toBe(true);
    expect(text()).not.toContain('Volver a lo sugerido');
    expect(document.activeElement).toBe(host().querySelector('.reset-weights button'));
  });

  it('is read only in a published or deactivated chest', () => {
    render(start(), true);

    expect(text()).toContain('Los premios y pesos de rareza quedan fijos');
    expect(text()).not.toContain('Mové un premio');
    expect(host().querySelector('[data-move]')).toBeNull();
    expect(host().querySelector('.step-tools')).toBeNull();
    expect(host().querySelector('.drop-hint')).toBeNull();
    expect(host().querySelector('.prize.cdk-drag-disabled')).not.toBeNull();
    expect(
      Array.from(host().querySelectorAll<HTMLInputElement>('.column-weight input')).every(
        input => input.disabled,
      ),
    ).toBe(true);
  });
});
