import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton, GenericDropdown, GenericMenuItem } from '@2026-p4-fe/ui';

import { AuditExportFormat, MAX_EXPORT_ROWS } from '../../data-access/admin-audit.models';

/** Formats the history can be downloaded in, as the parameter catalog offers them. */
const EXPORT_FORMATS: GenericMenuItem[] = [
  { id: 'json', label: 'JSON' },
  { id: 'csv', label: 'CSV' },
];

/**
 * Export menu of the audit screen (FX-02): one "Exportar" dropdown with JSON and CSV, the same
 * control the parameter catalog uses. Presentational: it only emits the format the ADMIN picked;
 * the page reads the filtered history and saves the file. The dropdown has no disabled state, so
 * a disabled button takes its place while there is nothing to export or an export is running.
 */
@Component({
  selector: 'app-admin-audit-export',
  imports: [GenericButton, GenericDropdown],
  template: `
    <div
      class="audit-export"
      role="group"
      [attr.aria-label]="'Exportar la auditoría filtrada, hasta ' + maxRows + ' registros'"
    >
      @if (disabled() || exporting()) {
        <generic-button variant="ghost" size="sm" [disabled]="true">
          {{ exporting() ? 'Exportando...' : 'Exportar' }}
        </generic-button>
      } @else {
        <generic-dropdown
          align="right"
          label="Exportar"
          [items]="formats"
          (itemSelect)="onSelect($event)"
        />
      }
    </div>
  `,
  styles: `
    .audit-export {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      align-items: center;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAuditExportComponent {
  /** True when there is nothing to export: loading, failed or empty history. */
  readonly disabled = input(false);

  /** True while the page reads the history for an export. */
  readonly exporting = input(false);

  /** Emits the format the ADMIN wants to download. */
  readonly exportRequested = output<AuditExportFormat>();

  readonly maxRows = MAX_EXPORT_ROWS;
  readonly formats = EXPORT_FORMATS;

  onSelect(item: GenericMenuItem): void {
    this.request(item.id as AuditExportFormat);
  }

  request(format: AuditExportFormat): void {
    if (!this.disabled() && !this.exporting()) {
      this.exportRequested.emit(format);
    }
  }
}
