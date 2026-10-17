import type { DebugElement } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { vi } from 'vitest';

import {
  GenericButton,
  GenericCheckbox,
  GenericInput,
  GenericSearchField,
  GenericSelect,
  GenericSwitch,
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
  'notifications.filters.allCategories': 'Todas las categorías',
  'notifications.filters.categoryWithUnread': '{{ name }} ({{ count }})',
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
    create('compact');
    fire(GenericSearchField, 'valueChange', 'par');
    fire(GenericSearchField, 'valueChange', 'parcial');
    expect(emitted).toEqual([]);

    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    expect(emitted).toEqual([{ ...EMPTY_NOTIFICATION_FILTERS, q: 'parcial' }]);
  });

  it('clears the search at once', () => {
    vi.useFakeTimers();
    create('compact', { ...EMPTY_NOTIFICATION_FILTERS, q: 'parcial' });

    fire(GenericSearchField, 'valueChange', '');

    expect(emitted).toEqual([EMPTY_NOTIFICATION_FILTERS]);
  });

  it('offers all categories plus each one, with translated names and unread counts', () => {
    create('compact');

    const select = child(GenericSelect).componentInstance as {
      options: () => { value: string; label: string }[];
    };
    const options = select.options();

    expect(options).toEqual([
      { value: ALL_CATEGORIES, label: 'Todas las categorías' },
      { value: 'CHAT', label: 'Mensajes (2)' },
      { value: 'CUSTOM', label: 'Personalizada' },
    ]);
  });

  it('picks one category in the compact selector and goes back to all', () => {
    create('compact');
    fire(GenericSelect, 'valueChange', 'CHAT');
    fire(GenericSelect, 'valueChange', ALL_CATEGORIES);

    expect(emitted.map(filters => filters.categories)).toEqual([['CHAT'], []]);
  });

  it('toggles unread-only', () => {
    create('compact');

    fire(GenericSwitch, 'checkedChange', true);

    expect(emitted).toEqual([{ ...EMPTY_NOTIFICATION_FILTERS, unreadOnly: true }]);
  });

  it('adds and removes categories in the full version', () => {
    create('full', { ...EMPTY_NOTIFICATION_FILTERS, categories: ['CUSTOM'] });

    fire(GenericCheckbox, 'checkedChange', true, 0);
    fire(GenericCheckbox, 'checkedChange', false, 1);

    expect(emitted.map(filters => filters.categories)).toEqual([['CUSTOM', 'CHAT'], []]);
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
