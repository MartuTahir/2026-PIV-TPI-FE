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

import { TPipe } from '../../../../../../core/i18n';
import { AuditFilters, EMPTY_AUDIT_FILTERS } from '../../data-access/admin-audit.models';
import { todayIsoDate } from '../../../../utils/date-range.util';
import { GROUPED_EVENT_CATEGORIES } from '../audit-event-types';

/** Message shown when the time range is inverted. */
export const INVERTED_RANGE_MESSAGE = 'La fecha "desde" debe ser anterior a la fecha "hasta".';

/** Message shown when a custom range date is in the future: the history has nothing there yet. */
export const FUTURE_DATE_MESSAGE = 'No podés elegir una fecha futura.';

export const PERIOD_OPTIONS: GenericSelectOption[] = [
  { value: '7d', label: 'Últimos 7 días' },
  { value: 'today', label: 'Hoy' },
  { value: '24h', label: 'Últimas 24 horas' },
  { value: '30d', label: 'Últimos 30 días' },
  { value: 'any', label: 'Cualquier fecha' },
  { value: 'custom', label: 'Personalizado…' },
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

  /** Emitted with trimmed values when the ADMIN applies or clears the filters. */
  readonly filtersApplied = output<AuditFilters>();

  readonly groupedCategories = GROUPED_EVENT_CATEGORIES;
  readonly periodOptions = PERIOD_OPTIONS;

  readonly search = signal('');
  readonly selectedEvents = signal<string[]>([]);
  readonly period = signal('7d');
  readonly customFrom = signal('');
  readonly customTo = signal('');
  /** Local today (`yyyy-MM-dd`): caps the custom range pickers; refreshed when a date field takes focus. */
  readonly today = signal(todayIsoDate());

  readonly isEventMenuOpen = signal(false);

  readonly isCustomPeriod = computed(() => this.period() === 'custom');

  readonly eventTriggerLabel = computed(() => {
    const count = this.selectedEvents().length;
    if (count === 0) {
      return 'Todos los eventos';
    }
    return `${count} seleccionado${count === 1 ? '' : 's'}`;
  });

  readonly isAllEventsSelected = computed(() => {
    const all = this.groupedCategories.flatMap(g => g.events.map(e => e.value));
    return all.length > 0 && all.every(v => this.selectedEvents().includes(v));
  });

  // Plain string comparison is enough: the values are zero-padded `yyyy-MM-dd` in local time.
  readonly rangeError = computed(() => {
    if (this.period() !== 'custom') {
      return '';
    }
    const today = this.today();
    if (this.customFrom() > today || this.customTo() > today) {
      return FUTURE_DATE_MESSAGE;
    }
    if (this.customFrom() && this.customTo() && this.customFrom() > this.customTo()) {
      return INVERTED_RANGE_MESSAGE;
    }
    return '';
  });

  /** Refreshes the today cap, so a screen left open past midnight keeps working. */
  refreshToday(): void {
    this.today.set(todayIsoDate());
  }

  readonly hasFilters = computed(() => {
    const hasSearch = this.search().trim() !== '';
    const hasEvents = this.selectedEvents().length > 0;
    const hasNonDefaultPeriod = this.period() !== '7d' && this.period() !== '';
    const hasCustomDates = this.customFrom() !== '' || this.customTo() !== '';
    return hasSearch || hasEvents || hasNonDefaultPeriod || hasCustomDates;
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

  toggleEvent(value: string): void {
    this.selectedEvents.update(prev =>
      prev.includes(value) ? prev.filter(v => v !== value) : [...prev, value],
    );
  }

  toggleAllEvents(): void {
    if (this.isAllEventsSelected()) {
      this.selectedEvents.set([]);
    } else {
      const all = this.groupedCategories.flatMap(g => g.events.map(e => e.value));
      this.selectedEvents.set(all);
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

    this.filtersApplied.emit({
      resource: isActor ? '' : rawSearch,
      actorId: isActor ? rawSearch : '',
      eventType: this.selectedEvents().join(','),
      from,
      to,
    });
  }

  clear(): void {
    this.search.set('');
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
