import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericButtonStyle,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { AuditFilters, EMPTY_AUDIT_FILTERS } from '../../data-access/admin-audit.models';
import { todayIsoDate } from '../../../../utils/date-range.util';
import { GROUPED_EVENT_CATEGORIES } from '../../data-access/audit-event-types';

/** i18n prefix of the filter texts. */
const FILTER_KEYS = 'admin.backoffice.audit.filters';

/** i18n key of the message shown when the time range is inverted. */
export const INVERTED_RANGE_KEY = `${FILTER_KEYS}.invertedRange`;

/** i18n key shown when a custom range date is in the future: the history has nothing there yet. */
export const FUTURE_DATE_KEY = `${FILTER_KEYS}.futureDate`;

/** Interface for entity / theme options in the filter bar. */
export interface EntityOption {
  value: string;
  labelKey: string;
}

/** Entity / Theme options of the filter, derived from GROUPED_EVENT_CATEGORIES with an 'all' option. */
export const ENTITY_OPTIONS: readonly EntityOption[] = [
  { value: 'all', labelKey: `${FILTER_KEYS}.allEntities` },
  ...GROUPED_EVENT_CATEGORIES.map(category => ({
    value: category.groupKey,
    labelKey: category.nameKey,
  })),
] as const;

/** Periods of the date filter, by value and the i18n key of their name. */
export const PERIOD_OPTIONS: { value: string; labelKey: string }[] = [
  { value: '7d', labelKey: `${FILTER_KEYS}.periods.last7Days` },
  { value: 'today', labelKey: `${FILTER_KEYS}.periods.today` },
  { value: '24h', labelKey: `${FILTER_KEYS}.periods.last24Hours` },
  { value: '30d', labelKey: `${FILTER_KEYS}.periods.last30Days` },
  { value: 'any', labelKey: `${FILTER_KEYS}.periods.any` },
  { value: 'custom', labelKey: `${FILTER_KEYS}.periods.custom` },
];

/**
 * Presentational filter bar of the audit screen.
 * Provides a unified search field, a multi-select event type dropdown,
 * and a human-friendly period selector with optional custom date range.
 */
@Component({
  selector: 'app-admin-audit-filters',
  standalone: true,
  imports: [GenericSearchField, GenericSelect, GenericButton, GenericButtonStyle, TPipe],
  templateUrl: './admin-audit-filters.component.html',
  styleUrl: './admin-audit-filters.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAuditFiltersComponent {
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly i18n = inject(I18nPort);

  /** Emitted with trimmed values when the ADMIN applies or clears the filters. */
  readonly filtersApplied = output<AuditFilters>();

  readonly groupedCategories = GROUPED_EVENT_CATEGORIES;
  readonly entity = signal('all');

  readonly entityOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return ENTITY_OPTIONS.map(({ value, labelKey }) => ({ value, label: this.i18n.t(labelKey) }));
  });

  readonly periodOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return PERIOD_OPTIONS.map(({ value, labelKey }) => ({ value, label: this.i18n.t(labelKey) }));
  });

  readonly search = signal('');
  readonly selectedEvents = signal<string[]>([]);
  readonly period = signal('7d');
  readonly customFrom = signal('');
  readonly customTo = signal('');
  /** Local today (`yyyy-MM-dd`): caps the custom range pickers; refreshed when a date field takes focus. */
  readonly today = signal(todayIsoDate());

  readonly isEventMenuOpen = signal(false);

  readonly isCustomPeriod = computed(() => this.period() === 'custom');

  readonly visibleCategories = computed(() => {
    const selected = this.entity();
    if (!selected || selected === 'all') {
      return this.groupedCategories;
    }
    return this.groupedCategories.filter(category => category.groupKey === selected);
  });

  readonly eventTriggerLabel = computed(() => {
    this.i18n.lang();
    const count = this.selectedEvents().length;
    if (count === 0) {
      return this.i18n.t(`${FILTER_KEYS}.allEvents`);
    }
    return count === 1
      ? this.i18n.t(`${FILTER_KEYS}.selectedOne`)
      : this.i18n.t(`${FILTER_KEYS}.selectedMany`, { count });
  });

  readonly isAllEventsSelected = computed(() => {
    const all = this.visibleCategories().flatMap(g => g.events.map(e => e.value));
    return all.length > 0 && all.every(v => this.selectedEvents().includes(v));
  });

  // Plain string comparison is enough: the values are zero-padded `yyyy-MM-dd` in local time.
  /** i18n key of the range error, or '' when the range is valid. */
  readonly rangeError = computed(() => {
    if (this.period() !== 'custom') {
      return '';
    }
    const today = this.today();
    if (this.customFrom() > today || this.customTo() > today) {
      return FUTURE_DATE_KEY;
    }
    if (this.customFrom() && this.customTo() && this.customFrom() > this.customTo()) {
      return INVERTED_RANGE_KEY;
    }
    return '';
  });

  /** Refreshes the today cap, so a screen left open past midnight keeps working. */
  refreshToday(): void {
    this.today.set(todayIsoDate());
  }

  readonly hasFilters = computed(() => {
    const hasSearch = this.search().trim() !== '';
    const hasEntity = this.entity() !== 'all' && this.entity() !== '';
    const hasEvents = this.selectedEvents().length > 0;
    const hasNonDefaultPeriod = this.period() !== '7d' && this.period() !== '';
    const hasCustomDates = this.customFrom() !== '' || this.customTo() !== '';
    return hasSearch || hasEntity || hasEvents || hasNonDefaultPeriod || hasCustomDates;
  });

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node | null;
    if (target && !this.elementRef.nativeElement.contains(target)) {
      this.isEventMenuOpen.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.isEventMenuOpen.set(false);
  }

  toggleEventMenu(event?: Event): void {
    event?.stopPropagation();
    this.isEventMenuOpen.update(open => !open);
  }

  setEntity(value: string): void {
    const isAllowed = ENTITY_OPTIONS.some(option => option.value === value);
    if (!isAllowed) {
      return;
    }
    this.entity.set(value);
    if (value !== 'all' && value !== '') {
      const category = this.groupedCategories.find(g => g.groupKey === value);
      const allowed = category ? category.events.map(e => e.value) : [];
      this.selectedEvents.update(prev => prev.filter(t => allowed.includes(t)));
    }
  }

  toggleEvent(value: string): void {
    this.selectedEvents.update(prev =>
      prev.includes(value) ? prev.filter(v => v !== value) : [...prev, value],
    );
  }

  toggleAllEvents(): void {
    const visible = this.visibleCategories().flatMap(g => g.events.map(e => e.value));
    if (this.isAllEventsSelected()) {
      this.selectedEvents.update(prev => prev.filter(v => !visible.includes(v)));
    } else {
      this.selectedEvents.update(prev => Array.from(new Set([...prev, ...visible])));
    }
  }

  clearSelectedEvents(event?: Event): void {
    event?.stopPropagation();
    this.selectedEvents.set([]);
  }

  setPeriod(value: string): void {
    this.period.set(value);
    if (value !== 'custom') {
      this.customFrom.set('');
      this.customTo.set('');
    }
  }

  apply(): void {
    if (this.rangeError() !== '') {
      return;
    }
    const rawSearch = this.search().trim();
    const isActor = rawSearch.includes('@') || rawSearch.toLowerCase().startsWith('usr');
    const { from, to } = calculatePeriodBounds(this.period(), this.customFrom(), this.customTo());

    const entityVal = this.entity() === 'all' ? '' : this.entity();
    let eventsVal = this.selectedEvents().join(',');
    if (!eventsVal && entityVal) {
      const group = this.groupedCategories.find(g => g.groupKey === entityVal);
      if (group) {
        eventsVal = group.events.map(e => e.value).join(',');
      }
    }

    this.filtersApplied.emit({
      resource: isActor ? '' : rawSearch,
      actorId: isActor ? rawSearch : '',
      eventType: eventsVal,
      entity: entityVal,
      from,
      to,
    });
  }

  clear(): void {
    this.search.set('');
    this.entity.set('all');
    this.selectedEvents.set([]);
    this.period.set('');
    this.customFrom.set('');
    this.customTo.set('');
    this.filtersApplied.emit({ ...EMPTY_AUDIT_FILTERS });
  }
}

/**
 * Calculates start and end local ISO datetime bounds based on the selected period.
 */
export function calculatePeriodBounds(
  period: string,
  customFrom: string,
  customTo: string,
  now = new Date(),
): { from: string; to: string } {
  if (period === 'custom') {
    return {
      from: customFrom ? `${customFrom}T00:00` : '',
      to: customTo ? `${customTo}T23:59` : '',
    };
  }
  if (!period || period === 'any') {
    return { from: '', to: '' };
  }

  const toDate = new Date(now);
  const fromDate = new Date(now);

  if (period === 'today') {
    fromDate.setHours(0, 0, 0, 0);
    toDate.setHours(23, 59, 59, 999);
  } else if (period === '24h') {
    fromDate.setTime(now.getTime() - 24 * 60 * 60 * 1000);
  } else if (period === '7d') {
    fromDate.setDate(fromDate.getDate() - 7);
    fromDate.setHours(0, 0, 0, 0);
    toDate.setHours(23, 59, 59, 999);
  } else if (period === '30d') {
    fromDate.setDate(fromDate.getDate() - 30);
    fromDate.setHours(0, 0, 0, 0);
    toDate.setHours(23, 59, 59, 999);
  }

  return {
    from: formatLocalDatetime(fromDate),
    to: formatLocalDatetime(toDate),
  };
}

function formatLocalDatetime(date: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const h = pad(date.getHours());
  const min = pad(date.getMinutes());
  return `${y}-${m}-${d}T${h}:${min}`;
}
