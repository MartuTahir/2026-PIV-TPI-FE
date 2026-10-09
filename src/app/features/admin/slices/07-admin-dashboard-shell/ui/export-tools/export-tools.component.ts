import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButton, GenericCard, GenericIcon, GenericTitle } from '@2026-p4-fe/ui';

/** Data set the admin can download. */
export type ExportDataset = 'parameters' | 'audit';

/** File format of a download. */
export type ExportFormat = 'json' | 'csv';

/** A download asked for by the admin; the host page builds and saves the file. */
export interface ExportRequest {
  dataset: ExportDataset;
  format: ExportFormat;
}

/**
 * One-click export buttons for the parameters catalog and the audit log
 * (Slice 07). Pure presentational component: it only knows how many rows
 * each data set has and emits what the admin asked for. With no rows the
 * buttons stay disabled, so nothing is ever downloaded from sample data.
 */
@Component({
  selector: 'app-export-tools',
  standalone: true,
  imports: [GenericCard, GenericButton, GenericIcon, GenericTitle],
  templateUrl: './export-tools.component.html',
  styleUrl: './export-tools.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExportToolsComponent {
  /** Rows of the parameters catalog available for export. */
  readonly parametersCount = input(0);

  /** Rows of the audit log available for export. */
  readonly auditLogsCount = input(0);

  /** True while the host page is still loading its data. */
  readonly loading = input(false);

  /** Emits the data set and format the admin wants to download. */
  readonly exportRequested = output<ExportRequest>();

  readonly canExportParameters = computed(() => !this.loading() && this.parametersCount() > 0);
  readonly canExportAudit = computed(() => !this.loading() && this.auditLogsCount() > 0);

  requestExport(dataset: ExportDataset, format: ExportFormat): void {
    const allowed = dataset === 'parameters' ? this.canExportParameters() : this.canExportAudit();
    if (allowed) {
      this.exportRequested.emit({ dataset, format });
    }
  }
}
