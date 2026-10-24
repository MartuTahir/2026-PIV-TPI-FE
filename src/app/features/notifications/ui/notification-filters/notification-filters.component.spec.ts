import type { DebugElement } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { vi } from 'vitest';

import {
  GenericButton,
  GenericCheckbox,
  GenericFilterChips,
  GenericInput,
  GenericSearchField,
} from '@2026-p4-fe/ui';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import type { NotificationCategorySummary } from '../../data-access/models/notification.model';
import {
  EMPTY_NOTIFICATION_FILTERS,
  type NotificationFilters,
} from '../../data-access/notification-filters';
import {
  ALL_CATEGORIES,
  NotificationFiltersComponent,
  SEARCH_DEBOUNCE_MS,
} from './notification-filters.component';

const DICTIONARY = {
  'notifications.categories.CHAT': 'Mensajes',
  'notifications.filters.allCategories': 'Todas',
  'notifications.filters.invalidRange': 'Rango inválido',
};

const CATEGORIES: NotificationCategorySummary[] = [
  { code: 'CHAT', defaultLabel: 'Chat', sortOrder: 30, total: 4, unread: 2 },
  { code: 'CUSTOM', defaultLabel: 'Personalizada', sortOrder: 70, total: 1, unread: 0 },
];

describe('NotificationFiltersComponent', () => {
  let fixture: ComponentFixture<NotificationFiltersComponent>;
  let emitted: NotificationFilters[];

  function create(variant: 'compact' | 'full', filters = EMPTY_NOTIFICATION_FILTERS): void {
    TestBed.configureTestingModule({
      imports: [NotificationFiltersComponent],
      providers: [provideFakeI18n(DICTIONARY)],
    });
    fixture = TestBed.createComponent(NotificationFiltersComponent);
    fixture.componentRef.setInput('variant', variant);
    fixture.componentRef.setInput('filters', filters);
    fixture.componentRef.setInput('categories', CATEGORIES);
    emitted = [];
    fixture.componentInstance.filtersChange.subscribe(value => emitted.push(value));
    fixture.detectChanges();
  }

  function child(type: new (...args: never[]) => unknown, index = 0): DebugElement {
    const match = fixture.debugElement.queryAll(By.directive(type))[index];
    if (!match) {
      throw new Error(`No ${type.name} at index ${index}`);
    }
    return match;
  }

  /** Fires an output the way the template listens to it, whether it is an output or a model. */
  function fire(
    type: new (...args: never[]) => unknown,
    event: string,
    value: unknown,
    index = 0,
  ): void {
    child(type, index).triggerEventHandler(event, value);
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  it('waits for the user to stop typing before searching', () => {
    vi.useFakeTimers();
    create('full');
    fire(GenericSearchField, 'valueChange', 'par');
    fire(GenericSearchField, 'valueChange', 'parcial');
    expect(emitted).toEqual([]);

    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    expect(emitted).toEqual([{ ...EMPTY_NOTIFICATION_FILTERS, q: 'parcial' }]);
  });

  it('clears the search at once', () => {
    vi.useFakeTimers();
    create('full', { ...EMPTY_NOTIFICATION_FILTERS, q: 'parcial' });

    fire(GenericSearchField, 'valueChange', '');

    expect(emitted).toEqual([EMPTY_NOTIFICATION_FILTERS]);
  });

  it('offers "all" plus each category as a chip, with translated names', () => {
    create('compact');

    const chips = child(GenericFilterChips).componentInstance as GenericFilterChips;

    expect(chips.options()).toEqual([
      { value: ALL_CATEGORIES, label: 'Todas' },
      { value: 'CHAT', label: 'Mensajes' },
      { value: 'CUSTOM', label: 'Personalizada' },
    ]);
    expect(chips.value()).toEqual([ALL_CATEGORIES]);
  });

  it('has no search box or dates in the compact version', () => {
    create('compact');

    expect(fixture.debugElement.query(By.directive(GenericSearchField))).toBeNull();
    expect(fixture.debugElement.query(By.directive(GenericInput))).toBeNull();
  });

  it('picks one category with a chip and goes back to all', () => {
    create('compact');
    fire(GenericFilterChips, 'valueChange', ['CHAT']);
    fire(GenericFilterChips, 'valueChange', [ALL_CATEGORIES]);

    expect(emitted.map(filters => filters.categories)).toEqual([['CHAT'], []]);
  });

  it('shows the selected category, and "all" for several picked through a link', () => {
    create('full', { ...EMPTY_NOTIFICATION_FILTERS, categories: ['CHAT'] });
    const chips = child(GenericFilterChips).componentInstance as GenericFilterChips;
    expect(chips.value()).toEqual(['CHAT']);

    fixture.componentRef.setInput('filters', {
      ...EMPTY_NOTIFICATION_FILTERS,
      categories: ['CHAT', 'CUSTOM'],
    });
    fixture.detectChanges();

    expect(chips.value()).toEqual([ALL_CATEGORIES]);
  });

  it('toggles unread-only', () => {
    create('compact');

    fire(GenericCheckbox, 'checkedChange', true);

    expect(emitted).toEqual([{ ...EMPTY_NOTIFICATION_FILTERS, unreadOnly: true }]);
  });

  it('sends the date range and does not send an inverted one', () => {
    create('full', { ...EMPTY_NOTIFICATION_FILTERS, to: '2026-10-10' });

    fire(GenericInput, 'valueChange', '2026-10-01', 0);
    fire(GenericInput, 'valueChange', '2026-10-20', 0);

    expect(emitted).toEqual([
      { ...EMPTY_NOTIFICATION_FILTERS, from: '2026-10-01', to: '2026-10-10' },
    ]);
  });

  it('explains an inverted range', () => {
    create('full', { ...EMPTY_NOTIFICATION_FILTERS, from: '2026-10-20', to: '2026-10-10' });

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Rango inválido');
  });

  it('clears every filter, and offers it only while one is in use', () => {
    create('full');
    expect(fixture.debugElement.queryAll(By.directive(GenericButton)).length).toBe(0);

    fixture.componentRef.setInput('filters', { ...EMPTY_NOTIFICATION_FILTERS, unreadOnly: true });
    fixture.detectChanges();
    const clear = fixture.debugElement.query(By.directive(GenericButton));
    (clear.nativeElement as HTMLElement).dispatchEvent(new Event('click'));

    expect(emitted).toEqual([EMPTY_NOTIFICATION_FILTERS]);
  });
});
