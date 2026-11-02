import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ItemCategory } from '../../data-access/item-category.models';
import { ItemCategoriesManagerComponent } from './item-categories-manager.component';

const CATEGORIES: ItemCategory[] = [
  { id: 1, name: 'Álgebra', itemCount: 3 },
  { id: 2, name: 'Geometría', itemCount: 1 },
];

describe('ItemCategoriesManagerComponent', () => {
  let fixture: ComponentFixture<ItemCategoriesManagerComponent>;
  let host: HTMLElement;

  function render(categories: readonly ItemCategory[] = CATEGORIES): void {
    fixture = TestBed.createComponent(ItemCategoriesManagerComponent);
    fixture.componentRef.setInput('categories', categories);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  it('puts the ghost cancel on the left of the primary save when renaming a row', () => {
    render();
    const rename = Array.from(host.querySelectorAll<HTMLElement>('.category-row generic-button'))
      .find(button => button.textContent?.trim() === 'Renombrar')
      ?.querySelector('button');
    rename?.click();
    fixture.detectChanges();

    const buttons = Array.from(host.querySelectorAll<HTMLElement>('.rename-form generic-button'));

    expect(buttons.map(button => button.textContent?.trim())).toEqual(['Cancelar', 'Guardar']);
    expect(buttons[0].querySelector('button')?.classList.contains('tpi-btn-ghost')).toBe(true);
    expect(buttons[1].querySelector('button')?.classList.contains('tpi-btn-primary')).toBe(true);
  });

  it('shows the row delete as a ghost destructive button, not as a main danger button', () => {
    render();
    const remove = Array.from(host.querySelectorAll<HTMLElement>('.category-row generic-button'))
      .find(button => button.textContent?.trim() === 'Borrar')
      ?.querySelector('button');

    expect(remove?.classList.contains('tpi-btn-ghost')).toBe(true);
    expect(remove?.classList.contains('tpi-danger')).toBe(true);
    expect(remove?.classList.contains('tpi-btn-danger')).toBe(false);
  });

  it('explains an empty list with an empty state', () => {
    render([]);

    const empty = host.querySelector('generic-empty-state');

    expect(empty?.textContent).toContain('Sin categorías');
    expect(empty?.textContent).toContain('Todavía no tenés categorías');
    expect(host.querySelector('.categories-empty')).toBeNull();
  });
});
