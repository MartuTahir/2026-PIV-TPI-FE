import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import {
  GenericButton,
  GenericCheckbox,
  GenericInput,
  GenericSearchField,
  GenericSelect,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type { NotificationCategorySummary } from '../../data-access/models/notification.model';
import { categoryLabel } from '../../data-access/notification-category-label';
import {
  EMPTY_NOTIFICATION_FILTERS,
  hasActiveFilters,
  type NotificationFilters,
} from '../../data-access/notification-filters';

/** Wait after the last keystroke before searching, so each letter is not a request. */
export const SEARCH_DEBOUNCE_MS = 300;

/** Value of the "all categories" option of the compact selector. */
export const ALL_CATEGORIES = 'ALL';

/** One category as the filters show it. */
interface CategoryChoice {
  readonly code: string;
  readonly label: string;
}

/**
 * Filters of the notification history.
 *
 * `compact` is the bell's version: one category at a time, unread-only and search.
 * `full` is the history page's version: several categories, dates and a clear button.
 * It only emits the new filters; the owner decides what to load.
 */
@Component({
  selector: 'app-notification-filters',
  imports: [GenericButton, GenericCheckbox, GenericInput, GenericSearchField, GenericSelect, TPipe],
  templateUrl: './notification-filters.component.html',
  styleUrl: './notification-filters.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationFiltersComponent {
  private readonly i18n = inject(I18nPort);
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  /** Filters currently applied by the owner. */
  readonly filters = input.required<NotificationFilters>();
  /** Categories the user has notifications in, with their counters. */
  readonly categories = input<readonly NotificationCategorySummary[]>([]);
  readonly variant = input<'compact' | 'full'>('full');
  /** Whether the full version carries its own clear button; a host with a results bar hides it. */
  readonly showClear = input(true);

  /** New filters picked by the user. */
  readonly filtersChange = output<NotificationFilters>();

  /** Search box text, ahead of the debounced filter it turns into. */
  protected readonly query = linkedSignal(() => this.filters().q);

  protected readonly choices = computed<CategoryChoice[]>(() =>
    this.categories().map(category => ({
      code: category.code,
      label: this.choiceLabel(category),
    })),
  );

  protected readonly categoryOptions = computed<GenericSelectOption[]>(() => [
    { value: ALL_CATEGORIES, label: this.i18n.t('notifications.filters.allCategories') },
    ...this.choices().map(choice => ({ value: choice.code, label: choice.label })),
  ]);

  /** The compact selector shows one category; several picked on the page read as "all". */
  protected readonly selectedCategory = computed(() => {
    const selected = this.filters().categories;
    return selected.length === 1 ? selected[0] : ALL_CATEGORIES;
  });

  protected readonly hasFilters = computed(() => hasActiveFilters(this.filters()));

  protected readonly invalidRange = computed(() => {
    const { from, to } = this.filters();
    return from !== null && to !== null && from > to;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancelSearch());
  }

  protected isSelected(code: string): boolean {
    return this.filters().categories.includes(code);
  }

  protected selectCategory(value: string): void {
    this.emit({ categories: value === ALL_CATEGORIES ? [] : [value] });
  }

  protected toggleCategory(code: string, checked: boolean): void {
    const current = this.filters().categories.filter(selected => selected !== code);
    this.emit({ categories: checked ? [...current, code] : current });
  }

  protected setUnreadOnly(unreadOnly: boolean): void {
    this.emit({ unreadOnly });
  }

  protected setQuery(value: string): void {
    this.query.set(value);
    this.cancelSearch();
    if (value.trim().length === 0) {
      // Clearing the box shows everything at once; there is nothing to wait for.
      this.emit({ q: '' });
      return;
    }
    this.searchTimer = setTimeout(() => {
      this.searchTimer = null;
      this.emit({ q: value });
    }, SEARCH_DEBOUNCE_MS);
  }

  protected setFrom(value: string): void {
    this.emit({ from: value || null });
  }

  protected setTo(value: string): void {
    this.emit({ to: value || null });
  }

  protected clear(): void {
    this.cancelSearch();
    this.query.set('');
    this.filtersChange.emit(EMPTY_NOTIFICATION_FILTERS);
  }

  private choiceLabel(category: NotificationCategorySummary): string {
    const name = categoryLabel(this.i18n, category.code, category.defaultLabel);
    if (category.unread === 0) {
      return name;
    }
    return this.i18n.t('notifications.filters.categoryWithUnread', {
      name,
      count: category.unread,
    });
  }

  private emit(change: Partial<NotificationFilters>): void {
    const next = { ...this.filters(), ...change };
    if (next.from !== null && next.to !== null && next.from > next.to) {
      // The template explains the problem; asking the backend would only return 400.
      return;
    }
    this.filtersChange.emit(next);
  }

  private cancelSearch(): void {
    if (this.searchTimer !== null) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
  }
}
