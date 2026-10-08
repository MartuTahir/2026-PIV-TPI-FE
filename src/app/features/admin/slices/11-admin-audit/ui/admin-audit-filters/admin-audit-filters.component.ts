import { ChangeDetectionStrategy, Component, computed, output, signal } from '@angular/core';

import { GenericButton, GenericCard, GenericInput, GenericSelect } from '@2026-p4-fe/ui';

import { AuditFilters, EMPTY_AUDIT_FILTERS } from '../../data-access/admin-audit.models';
import { EVENT_TYPE_OPTIONS } from '../audit-event-types';

/** Message shown when the time range is inverted. */
export const INVERTED_RANGE_MESSAGE = 'La fecha "desde" debe ser anterior a la fecha "hasta".';

/**
 * Presentational filter bar of the audit screen. It keeps the typed values
 * locally and only emits them when the ADMIN applies or clears the filters.
 */
@Component({
  selector: 'app-admin-audit-filters',
  standalone: true,
  imports: [GenericCard, GenericInput, GenericSelect, GenericButton],
  templateUrl: './admin-audit-filters.component.html',
  styleUrl: './admin-audit-filters.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAuditFiltersComponent {
  /** Emitted with trimmed values when the ADMIN applies or clears the filters. */
  readonly filtersApplied = output<AuditFilters>();

  readonly eventTypeOptions = EVENT_TYPE_OPTIONS;

  readonly resource = signal('');
  readonly actorId = signal('');
  readonly eventType = signal('');
  /** `datetime-local` values: `yyyy-MM-ddTHH:mm`, so text order is chronological. */
  readonly from = signal('');
  readonly to = signal('');

  // Plain string comparison is enough: both values are zero-padded
  // `yyyy-MM-ddTHH:mm` in the same local time zone, so lexicographic order
  // equals chronological order and no Date parsing is needed.
  readonly rangeError = computed(() =>
    this.from() !== '' && this.to() !== '' && this.from() > this.to() ? INVERTED_RANGE_MESSAGE : '',
  );

  apply(): void {
    if (this.rangeError() !== '') {
      return;
    }
    this.filtersApplied.emit({
      resource: this.resource().trim(),
      actorId: this.actorId().trim(),
      eventType: this.eventType().trim(),
      from: this.from(),
      to: this.to(),
    });
  }

  clear(): void {
    this.resource.set('');
    this.actorId.set('');
    this.eventType.set('');
    this.from.set('');
    this.to.set('');
    this.filtersApplied.emit({ ...EMPTY_AUDIT_FILTERS });
  }
}
