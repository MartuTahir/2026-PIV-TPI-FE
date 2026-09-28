import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AVAILABLE_SECTIONS, AvailableAccountingItem } from '../../data-access/accounting.models';
import {
  AvailableItemsCarouselComponent,
  CAROUSEL_ITEMS_PER_PAGE,
} from './available-items-carousel.component';

describe('AvailableItemsCarouselComponent', () => {
  let fixture: ComponentFixture<AvailableItemsCarouselComponent>;
  let component: AvailableItemsCarouselComponent;
  let host: HTMLElement;

  const items = (count: number): AvailableAccountingItem[] =>
    Array.from({ length: count }, (_, index) => ({
      id: `i${index}`,
      type: 'general',
      name: `Item ${index}`,
      icon: 'star',
      quantity: 1,
      availableQuantity: 1,
    }));

  const render = (list: AvailableAccountingItem[]): void => {
    fixture.componentRef.setInput('items', list);
    fixture.detectChanges();
  };
  const visibleIds = (): string[] => component.visibleItems().map(item => item.id);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AvailableItemsCarouselComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(AvailableItemsCarouselComponent);
    component = fixture.componentInstance;
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('section', AVAILABLE_SECTIONS[0]);
  });

  it('renders the section badge and its description inside the card', () => {
    render(items(1));

    expect(host.querySelector('generic-card generic-badge')?.textContent?.trim()).toBe('Generales');
    expect(host.querySelector('.description')?.textContent).toContain(
      'Se pueden equipar en cualquier categoría',
    );
  });

  it('shows one page of items and moves one item per arrow', () => {
    render(items(CAROUSEL_ITEMS_PER_PAGE + 2));

    expect(host.querySelectorAll('.draggable').length).toBe(CAROUSEL_ITEMS_PER_PAGE);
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

    expect(host.querySelector('.empty')?.textContent).toContain('Sin items disponibles');
    expect(host.querySelector('.carousel')).toBeNull();
  });
});
