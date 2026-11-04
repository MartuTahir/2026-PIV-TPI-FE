import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ItemCategory } from '../../data-access/item-category.models';
import { ItemCategoryPickerComponent } from './item-category-picker.component';

/** A professor with many categories: the four first ones are the most used. */
const many = (): ItemCategory[] => [
  { id: 1, name: 'Angular – signals', itemCount: 9, parentId: null },
  { id: 2, name: 'POO', itemCount: 7, parentId: null },
  { id: 3, name: 'HTTP y REST', itemCount: 5, parentId: null },
  { id: 4, name: 'Testing', itemCount: 3, parentId: null },
  ...Array.from({ length: 16 }, (_, index) => ({
    id: 10 + index,
    name: `${index % 2 === 0 ? 'Java' : 'Lógica'} – tema ${index}`,
    itemCount: 0,
    parentId: null,
  })),
];

describe('ItemCategoryPickerComponent', () => {
  let fixture: ComponentFixture<ItemCategoryPickerComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  const render = (categories: ItemCategory[], selected: number[] = []): HTMLElement => {
    fixture = TestBed.createComponent(ItemCategoryPickerComponent);
    fixture.componentRef.setInput('categories', categories);
    fixture.componentRef.setInput('label', 'Categorías de la pregunta');
    fixture.componentRef.setInput('heading', 'Categorías');
    fixture.componentInstance.selected.set(selected);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const chips = (host: HTMLElement): string[] =>
    Array.from(host.querySelectorAll('generic-filter-chips button'), chip =>
      (chip.textContent ?? '').trim(),
    );

  const hint = (host: HTMLElement): string =>
    (host.querySelector('.picker-hint')?.textContent ?? '').trim();

  const search = (host: HTMLElement, text: string): void => {
    const input = host.querySelector<HTMLInputElement>('generic-search-field input')!;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  it('shows every category, with no search, when they are few', () => {
    const host = render(many().slice(0, 4));

    expect(host.querySelector('generic-search-field')).toBeNull();
    expect(chips(host)).toEqual(['Angular – signals', 'POO', 'HTTP y REST', 'Testing']);
  });

  it('pages the categories with arrows when they do not fit in one row, with no search', () => {
    const host = render(many().slice(0, 10));
    const arrow = (label: string): HTMLButtonElement =>
      Array.from(host.querySelectorAll<HTMLButtonElement>('generic-pagination button')).find(
        button => button.getAttribute('aria-label') === label,
      )!;

    expect(host.querySelector('generic-search-field')).toBeNull();
    expect(chips(host)).toHaveLength(4);
    expect(host.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('1');
    expect(arrow('Categorías anteriores').disabled).toBe(true);

    arrow('Más categorías').click();
    fixture.detectChanges();

    expect(host.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('2');
    expect(chips(host)).not.toContain('Angular – signals');
  });

  it('shows no arrows when every category fits in one page', () => {
    const host = render(many().slice(0, 4));

    expect(host.querySelector('generic-pagination')).toBeNull();
  });

  it('offers the most used ones while the search is empty, with nothing else to read', () => {
    const host = render([...many()].reverse());

    expect(chips(host)).toEqual(['Angular – signals', 'POO', 'HTTP y REST', 'Testing']);
    expect(hint(host)).toBe('');
  });

  it('explains the categories in the help beside the heading, not inside it', () => {
    const host = render(many());
    const trigger = host.querySelector<HTMLButtonElement>('app-help-hint button[aria-haspopup]');

    expect(trigger?.getAttribute('aria-label')).toBe('Ayuda: Categorías');
    expect(host.querySelector('h2 app-help-hint')).toBeNull();
  });

  it('keeps the chosen ones first and offers the other matches in a panel', () => {
    const host = render(many(), [2]);

    search(host, 'logica');

    expect(chips(host)).toEqual([
      'POO',
      'Lógica – tema 1',
      'Lógica – tema 3',
      'Lógica – tema 5',
      'Lógica – tema 7',
    ]);
    // The matches past the four in sight are one tap away, in the «+4 para elegir» panel.
    expect(host.querySelector('.more-chip')?.textContent?.trim()).toBe('+4 para elegir');
    expect(hint(host)).toBe('');
  });

  it('says nothing when every match is in sight, and says when nothing matches', () => {
    const host = render(many());

    search(host, 'tema 15');
    expect(hint(host)).toBe('');

    search(host, 'redes');
    expect(hint(host)).toBe('Sin resultados para «redes»');
  });

  it('does not say nothing matches when the match is already chosen', () => {
    const host = render(many(), [4]);

    search(host, 'testing');

    expect(chips(host)).toEqual(['Testing']);
    expect(hint(host)).toBe('');
  });

  describe('with subcategories', () => {
    const tree = (): ItemCategory[] => [
      { id: 1, name: 'Java', itemCount: 3, parentId: null },
      { id: 2, name: 'SQL', itemCount: 1, parentId: null },
      { id: 3, name: 'Teoría', itemCount: 2, parentId: 2 },
      { id: 4, name: 'Teoría', itemCount: 1, parentId: 1 },
    ];

    it('groups each subcategory under its parent and names the parent', () => {
      const host = render(tree());

      expect(chips(host)).toEqual(['Java', 'Java › Teoría', 'SQL', 'SQL › Teoría']);
    });

    it('lets choose a parent and a subcategory, and tells two equal names apart', () => {
      const host = render(tree(), [4, 1]);
      const pressed = Array.from(host.querySelectorAll('generic-filter-chips button'))
        .filter(chip => chip.getAttribute('aria-pressed') === 'true')
        .map(chip => (chip.textContent ?? '').trim());

      expect(pressed.sort()).toEqual(['Java', 'Java › Teoría']);
    });
  });

  describe('with subcategories', () => {
    const tree = (): ItemCategory[] => [
      { id: 1, name: 'Java', itemCount: 3, parentId: null },
      { id: 2, name: 'SQL', itemCount: 1, parentId: null },
      { id: 3, name: 'Teoría', itemCount: 2, parentId: 2 },
      { id: 4, name: 'Teoría', itemCount: 1, parentId: 1 },
    ];

    it('groups each subcategory under its parent and names the parent', () => {
      const host = render(tree());

      expect(chips(host)).toEqual(['Java', 'Java › Teoría', 'SQL', 'SQL › Teoría']);
    });

    it('lets choose a parent and a subcategory, and tells two equal names apart', () => {
      const host = render(tree(), [4, 1]);
      const pressed = Array.from(host.querySelectorAll('generic-filter-chips button'))
        .filter(chip => chip.getAttribute('aria-pressed') === 'true')
        .map(chip => (chip.textContent ?? '').trim());

      expect(pressed.sort()).toEqual(['Java', 'Java › Teoría']);
    });
  });
});
