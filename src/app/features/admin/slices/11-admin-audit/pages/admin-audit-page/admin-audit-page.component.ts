import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { GenericButton, GenericCallout, GenericSkeleton, GenericTitle } from '@2026-p4-fe/ui';

import { AuditFilters, EMPTY_AUDIT_FILTERS } from '../../data-access/admin-audit.models';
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
    GenericSkeleton,
    GenericCallout,
    GenericButton,
    GenericTitle,
    AdminAuditFiltersComponent,
    AdminAuditTableComponent,
  ],
  templateUrl: './admin-audit-page.component.html',
  styleUrl: './admin-audit-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAuditPageComponent {
  private readonly service = inject(AdminAuditService);

  readonly skeletonRows = [0, 1, 2, 3, 4];
  readonly appliedFilters = signal<AuditFilters>(EMPTY_AUDIT_FILTERS);
  readonly offset = signal(0);
  /**
   * Offsets of the pages already visited, newest last. "Anterior" pops the
   * last one instead of subtracting the page size, so it goes back to the
   * exact page the ADMIN saw even if the backend's `nextOffset` does not
   * advance by the page size.
   */
  private readonly visitedOffsets = signal<readonly number[]>([]);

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

  /** "N registros", with the filters note once the ADMIN has narrowed the history. */
  readonly resultLabel = computed(() => {
    const count = this.total() ?? this.entries().length;
    const filtered = Object.values(this.appliedFilters()).some(value => value !== '');
    return `${count} ${count === 1 ? 'registro' : 'registros'}${filtered ? ' con estos filtros' : ''}`;
  });

  readonly hasPrevious = computed(() => this.visitedOffsets().length > 0);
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
    this.visitedOffsets.set([]);
    this.offset.set(0);
  }

  nextPage(): void {
    const next = this.nextOffset();
    if (next !== null) {
      this.visitedOffsets.update(visited => [...visited, this.offset()]);
      this.offset.set(next);
    }
  }

  previousPage(): void {
    const visited = this.visitedOffsets();
    if (visited.length === 0) {
      return;
    }
    this.visitedOffsets.set(visited.slice(0, -1));
    this.offset.set(visited[visited.length - 1]);
  }

  retry(): void {
    this.auditResource.reload();
  }
}
