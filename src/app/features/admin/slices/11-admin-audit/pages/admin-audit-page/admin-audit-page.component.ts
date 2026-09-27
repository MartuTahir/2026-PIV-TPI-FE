import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import {
  AUDIT_PAGE_SIZE,
  AuditFilters,
  EMPTY_AUDIT_FILTERS,
} from '../../data-access/admin-audit.models';
import { AdminAuditService } from '../../data-access/admin-audit.service';
import { AuditErrorView, describeAuditError } from '../../data-access/audit-error';
import { AdminAuditFiltersComponent } from '../../ui/admin-audit-filters/admin-audit-filters.component';
import { AdminAuditTableComponent } from '../../ui/admin-audit-table/admin-audit-table.component';

/**
 * Administrative audit screen (S2, HU03): the ADMIN filters the history kept
 * by the identity service (T01) through `GET /backoffice/audit` and pages it
 * on the server with `offset` and `nextOffset`.
 */
@Component({
  selector: 'app-admin-audit-page',
  standalone: true,
  imports: [
    GenericSpinner,
    GenericCallout,
    GenericButton,
    AdminAuditFiltersComponent,
    AdminAuditTableComponent,
  ],
  templateUrl: './admin-audit-page.component.html',
  styleUrl: './admin-audit-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAuditPageComponent {
  private readonly service = inject(AdminAuditService);

  readonly appliedFilters = signal<AuditFilters>(EMPTY_AUDIT_FILTERS);
  readonly offset = signal(0);

  readonly auditResource = this.service.auditResource(() => ({
    filters: this.appliedFilters(),
    offset: this.offset(),
  }));

  readonly entries = computed(() => this.auditResource.value()?.items ?? []);
  readonly total = computed(() => this.auditResource.value()?.total ?? null);
  readonly nextOffset = computed(() => this.auditResource.value()?.nextOffset ?? null);

  readonly failure = computed<AuditErrorView | null>(() => {
    const error: unknown = this.auditResource.error();
    return error ? describeAuditError(error) : null;
  });

  readonly hasPrevious = computed(() => this.offset() > 0);
  readonly hasNext = computed(() => this.nextOffset() !== null);

  readonly rangeLabel = computed(() => {
    const count = this.entries().length;
    if (count === 0) {
      return '';
    }
    const first = this.offset() + 1;
    const last = this.offset() + count;
    const total = this.total();
    return total === null ? `Mostrando ${first}–${last}` : `Mostrando ${first}–${last} de ${total}`;
  });

  /** A new search always starts from the first page. */
  applyFilters(filters: AuditFilters): void {
    this.appliedFilters.set(filters);
    this.offset.set(0);
  }

  nextPage(): void {
    const next = this.nextOffset();
    if (next !== null) {
      this.offset.set(next);
    }
  }

  previousPage(): void {
    this.offset.update(current => Math.max(0, current - AUDIT_PAGE_SIZE));
  }

  retry(): void {
    this.auditResource.reload();
  }
}
