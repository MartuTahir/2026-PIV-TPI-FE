import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ItemCategory } from '../../data-access/item-category.models';
import {
  ItemCategoriesManagerComponent,
  SubcategoryCreate,
} from './item-categories-manager.component';

const CATEGORIES: ItemCategory[] = [
  { id: 1, name: 'Álgebra', itemCount: 3, parentId: null },
  { id: 2, name: 'Geometría', itemCount: 1, parentId: null },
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

  describe('subcategories', () => {
    const TREE: ItemCategory[] = [
      { id: 1, name: 'Java', itemCount: 4, parentId: null },
      { id: 2, name: 'Teoría', itemCount: 2, parentId: 1 },
      { id: 3, name: 'SQL', itemCount: 0, parentId: null },
    ];

    const rows = (): HTMLElement[] =>
      Array.from(host.querySelectorAll<HTMLElement>('.category-row'));
    const button = (row: HTMLElement, text: string): HTMLButtonElement | undefined =>
      Array.from(row.querySelectorAll<HTMLElement>('generic-button'))
        .find(candidate => candidate.textContent?.trim() === text)
        ?.querySelector('button') ?? undefined;

    it('lists each subcategory under its parent, indented', () => {
      render(TREE);

      expect(rows().map(row => row.querySelector('.category-name')?.textContent?.trim())).toEqual([
        'Java',
        'Teoría',
        'SQL',
      ]);
      expect(rows().map(row => row.classList.contains('is-sub'))).toEqual([false, true, false]);
    });

    it('offers the action to add a subcategory only on the first-level categories', () => {
      render(TREE);

      expect(rows().map(row => !!button(row, 'Agregar subcategoría'))).toEqual([true, false, true]);
    });

    it('creates a subcategory of the category it was asked on', () => {
      render(TREE);
      const created: SubcategoryCreate[] = [];
      fixture.componentInstance.createSub.subscribe(event => created.push(event));

      button(rows()[0], 'Agregar subcategoría')!.click();
      fixture.detectChanges();
      fixture.componentInstance.childName.set(' Práctica ');
      fixture.detectChanges();
      host.querySelector<HTMLFormElement>('.sub-form')!.dispatchEvent(new Event('submit'));

      expect(created).toEqual([{ parentId: 1, name: 'Práctica' }]);
    });

    it('disables the action, with a notice, once the category has 20 subcategories', () => {
      const full: ItemCategory[] = [
        { id: 1, name: 'Java', itemCount: 0, parentId: null },
        { id: 2, name: 'Álgebra', itemCount: 0, parentId: null },
        ...Array.from({ length: 20 }, (_, index) => ({
          id: 10 + index,
          name: `Tema ${String(index).padStart(2, '0')}`,
          itemCount: 0,
          parentId: 1,
        })),
      ];
      render(full);
      // Rows come in tree order: Álgebra, Java, then the subcategories of Java.
      const sql = rows()[0];
      const java = rows()[1];

      expect(button(java, 'Agregar subcategoría')!.disabled).toBe(true);
      expect(java.querySelector('.sub-limit')?.textContent).toContain('20 subcategorías');
      expect(button(sql, 'Agregar subcategoría')!.disabled).toBe(false);
    });

    it('shows the error of the subcategory next to its field', () => {
      render(TREE);
      fixture.componentRef.setInput('childError', 'Solo hay un nivel.');
      button(rows()[0], 'Agregar subcategoría')!.click();
      fixture.detectChanges();

      expect(host.querySelector('.sub-form')?.textContent).toContain('Solo hay un nivel.');
    });

    it('renames and deletes both levels the same way', () => {
      render(TREE);
      const removed: ItemCategory[] = [];
      fixture.componentInstance.remove.subscribe(category => removed.push(category));

      button(rows()[1], 'Borrar')!.click();
      button(rows()[0], 'Borrar')!.click();
      button(rows()[1], 'Renombrar')!.click();
      fixture.detectChanges();

      expect(removed.map(category => category.id)).toEqual([2, 1]);
      expect(fixture.componentInstance.editingId()).toBe(2);
    });
  });
});
