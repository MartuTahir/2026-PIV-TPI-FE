import type { CdkDragDrop } from '@angular/cdk/drag-drop';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AccountingItem, ITEM_SCOPE_SECTIONS } from '../../data-access/accounting.models';
import {
  AvailableItemsCarouselComponent,
  CAROUSEL_ITEMS_PER_PAGE,
} from './available-items-carousel.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('AvailableItemsCarouselComponent', () => {
  let fixture: ComponentFixture<AvailableItemsCarouselComponent>;
  let component: AvailableItemsCarouselComponent;
  let host: HTMLElement;

  const items = (count: number): AccountingItem[] =>
    Array.from({ length: count }, (_, index) => ({
      id: `i${index}`,
      scope: 'ALL',
      name: `Item ${index}`,
      art: { kind: 'xp-boost', tier: 1 },
      quantity: 1,
    }));

  const render = (list: AccountingItem[]): void => {
    fixture.componentRef.setInput('items', list);
    fixture.detectChanges();
  };
  const visibleIds = (): string[] => component.visibleItems().map(item => item.id);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [AvailableItemsCarouselComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(AvailableItemsCarouselComponent);
    component = fixture.componentInstance;
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('section', ITEM_SCOPE_SECTIONS[0]);
  });

  it('renders the section badge and its description inside the card', () => {
    render(items(1));

    expect(host.querySelector('generic-card generic-badge')?.textContent?.trim()).toBe(
      'Todos los desafíos',
    );
    expect(host.querySelector('.description')?.textContent).toContain(
      'Sirven en cualquier desafío',
    );
  });

  it('shows one page of items and moves one item per arrow', () => {
    render(items(CAROUSEL_ITEMS_PER_PAGE + 2));

    expect(host.querySelectorAll('.item').length).toBe(CAROUSEL_ITEMS_PER_PAGE);
    expect(component.canGoBack()).toBe(false);
    expect(component.canGoForward()).toBe(true);

    component.next();
    expect(visibleIds()[0]).toBe('i1');

    component.next();
    component.next();
    expect(visibleIds()[0]).toBe('i2');
    expect(component.canGoForward()).toBe(false);

    component.previous();
    expect(visibleIds()[0]).toBe('i1');
    expect(component.canGoBack()).toBe(true);
  });

  it('disables both arrows when every item fits', () => {
    render(items(CAROUSEL_ITEMS_PER_PAGE));

    expect(component.canGoBack()).toBe(false);
    expect(component.canGoForward()).toBe(false);
  });

  it('clamps the position when items disappear', () => {
    render(items(CAROUSEL_ITEMS_PER_PAGE + 2));
    component.next();
    component.next();

    render(items(CAROUSEL_ITEMS_PER_PAGE));

    expect(component.start()).toBe(0);
    expect(visibleIds().length).toBe(CAROUSEL_ITEMS_PER_PAGE);
  });

  it('shows an empty message when the group has no available items', () => {
    render([]);

    expect(host.querySelector('.empty')?.textContent).toContain('Sin ítems disponibles');
    expect(host.querySelector('.track')).toBeNull();
  });

  it('keeps the drop zone when empty, so an equipped item can be dropped back', () => {
    render([]);

    expect(host.querySelector('.carousel.cdk-drop-list')).not.toBeNull();
  });

  it('makes every item draggable and gives it a labelled equip button', () => {
    render(items(2));

    expect(host.querySelectorAll('.item.cdk-drag').length).toBe(2);
    const button = host.querySelector('.item generic-button button');
    expect(button?.getAttribute('aria-label')).toBe('Equipar Item 0');
    expect(button?.textContent?.trim()).toBe('Equipar');
  });

  it('emits equip for the item of the clicked button', () => {
    const list = items(2);
    render(list);
    const equipped: AccountingItem[] = [];
    component.equip.subscribe(item => equipped.push(item));

    host.querySelectorAll<HTMLButtonElement>('.item generic-button button')[1].click();

    expect(equipped).toEqual([list[1]]);
  });

  it('does not equip while a selection is being saved', () => {
    render(items(1));
    fixture.componentRef.setInput('saving', true);
    fixture.detectChanges();
    const equipped: AccountingItem[] = [];
    component.equip.subscribe(item => equipped.push(item));

    component.requestEquip(items(1)[0]);

    expect(equipped).toEqual([]);
    expect(host.querySelector('.item.cdk-drag-disabled')).not.toBeNull();
  });

  it('reports an item dropped from the backpack as returned, and ignores its own drops', () => {
    render(items(1));
    const returned: AccountingItem[] = [];
    component.returned.subscribe(item => returned.push(item));
    const [item] = items(1);
    const drop = (sameList: boolean): CdkDragDrop<unknown, unknown, AccountingItem> => {
      const container = {};
      return {
        container,
        previousContainer: sameList ? container : {},
        item: { data: item },
      } as unknown as CdkDragDrop<unknown, unknown, AccountingItem>;
    };

    component.onDrop(drop(true));
    component.onDrop(drop(false));

    expect(returned).toEqual([item]);
  });
});
