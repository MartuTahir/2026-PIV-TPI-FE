import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { GenericButton, GenericCallout, GenericSkeleton, GenericTitle } from '@2026-p4-fe/ui';

import { ExportService } from '../../../07-admin-dashboard-shell/services/export.service';
import {
  AuditExport,
  AuditExportFormat,
  AuditFilters,
  EMPTY_AUDIT_FILTERS,
  MAX_EXPORT_ROWS,
} from '../../data-access/admin-audit.models';
import { AdminAuditService } from '../../data-access/admin-audit.service';
import { AUDIT_CSV_COLUMNS, toAuditExportRow } from '../../data-access/audit-entry.view';
import { AuditErrorView, describeAuditError } from '../../data-access/audit-error';
import { AdminAuditExportComponent } from '../../ui/admin-audit-export/admin-audit-export.component';
import { AdminAuditFiltersComponent } from '../../ui/admin-audit-filters/admin-audit-filters.component';
import { AdminAuditTableComponent } from '../../ui/admin-audit-table/admin-audit-table.component';

/** Shown when the export stopped at the cap: the file does not hold every match. */
export const TRUNCATED_EXPORT_NOTICE = `Se exportaron los primeros ${MAX_EXPORT_ROWS} registros. Acotá los filtros para exportar el resto.`;

/** File name of an export, without extension: one per local day, the zone of the dates inside. */
export function auditExportFileName(today: Date = new Date()): string {
  const month = `${today.getMonth() + 1}`.padStart(2, '0');
  const day = `${today.getDate()}`.padStart(2, '0');
  return `auditoria-administrativa-${today.getFullYear()}-${month}-${day}`;
}

/**
 * Administrative audit screen (S2, HU03): the ADMIN filters the history the
 * Backoffice keeps (FX-03) through `GET /backoffice/audit`, pages it on the
 * server with `offset` and `nextOffset` and exports it as JSON or CSV (FX-02).
 */
@Component({
  selector: 'app-admin-audit-page',
  standalone: true,
  imports: [
    GenericSkeleton,
    GenericCallout,
    GenericButton,
    GenericTitle,
    AdminAuditExportComponent,
    AdminAuditFiltersComponent,
    AdminAuditTableComponent,
  ],
  templateUrl: './admin-audit-page.component.html',
  styleUrl: './admin-audit-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAuditPageComponent {
  private readonly service = inject(AdminAuditService);
  private readonly exportService = inject(ExportService);
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);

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

  /** True while the history is being read for an export (FX-02). */
  readonly exporting = signal(false);
  /** Notice of the last export, e.g. that the cap cut it short. */
  readonly exportNotice = signal<string | null>(null);
  /** Why the last export failed, if it did. */
  readonly exportFailure = signal<AuditErrorView | null>(null);

  /** Nothing to export while the page loads, after a failure or without records. */
  readonly exportDisabled = computed(
    () => this.auditResource.isLoading() || this.failure() !== null || this.entries().length === 0,
  );

  /**
   * A new search always starts from the first page and drops the notices of
   * the last export, which no longer describe what is on screen.
   */
  applyFilters(filters: AuditFilters): void {
    this.exportNotice.set(null);
    this.exportFailure.set(null);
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

  /**
   * Downloads every record that matches the applied filters, not only the
   * page on screen, as JSON (the records as the front reads them, with
   * camelCase keys) or CSV (the table columns plus the trace and the payload).
   */
  exportHistory(format: AuditExportFormat): void {
    if (this.exporting() || this.exportDisabled()) {
      return;
    }
    this.exporting.set(true);
    this.exportNotice.set(null);
    this.exportFailure.set(null);
    this.service
      .fetchForExport(this.appliedFilters())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          this.saveExport(result, format);
          this.exportNotice.set(result.truncated ? TRUNCATED_EXPORT_NOTICE : null);
          this.exporting.set(false);
        },
        error: (error: unknown) => {
          this.exportFailure.set(describeAuditError(error));
          this.exporting.set(false);
        },
      });
  }

  private saveExport(result: AuditExport, format: AuditExportFormat): void {
    const fileName = auditExportFileName();
    if (format === 'json') {
      this.exportService.exportToJson(result.entries, fileName);
      return;
    }
    const rows = result.entries.map(entry => toAuditExportRow(entry, this.locale));
    this.exportService.exportToCsv(rows, fileName, AUDIT_CSV_COLUMNS);
  }
}
