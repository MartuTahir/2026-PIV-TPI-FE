import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButton, GenericCard, GenericIcon, GenericTitle } from '@2026-p4-fe/ui';

/** File format of a download. */
export type ExportFormat = 'json' | 'csv';

/**
 * One-click export buttons for the parameters catalog (Slice 07). Pure
 * presentational component: it only knows how many rows the catalog has and
 * emits the format the admin asked for. With no rows the buttons stay
 * disabled, so nothing is ever downloaded from sample data. The audit log
 * export lives in the audit screen.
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

  /** True while the host page is still loading its data. */
  readonly loading = input(false);

  /** Emits the format the admin wants to download. */
  readonly exportRequested = output<ExportFormat>();

  readonly canExport = computed(() => !this.loading() && this.parametersCount() > 0);

  requestExport(format: ExportFormat): void {
    if (this.canExport()) {
      this.exportRequested.emit(format);
    }
  }
}
