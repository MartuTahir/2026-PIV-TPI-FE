import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

import { AuditExportFormat, MAX_EXPORT_ROWS } from '../../data-access/admin-audit.models';

/**
 * Export buttons of the audit screen (FX-02). Presentational: it only emits
 * the format the ADMIN picked; the page reads the filtered history and saves
 * the file.
 */
@Component({
  selector: 'app-admin-audit-export',
  standalone: true,
  imports: [GenericButton],
  template: `
    <div class="audit-export" role="group" aria-label="Exportar la auditoría filtrada">
      <generic-button
        variant="gold"
        size="sm"
        [disabled]="disabled() || exporting()"
        (click)="request('json')"
      >
        {{ exporting() ? 'Exportando...' : 'Exportar JSON' }}
      </generic-button>
      <generic-button
        variant="gold"
        size="sm"
        [disabled]="disabled() || exporting()"
        (click)="request('csv')"
      >
        {{ exporting() ? 'Exportando...' : 'Exportar CSV' }}
      </generic-button>
      <span class="hint">Exporta los filtros aplicados, hasta {{ maxRows }} registros.</span>
    </div>
  `,
  styles: `
    .audit-export {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      align-items: center;
    }

    .hint {
      color: var(--tpi-text-secondary, #4b5563);
      font-size: 0.85rem;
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

  request(format: AuditExportFormat): void {
    if (!this.disabled() && !this.exporting()) {
      this.exportRequested.emit(format);
    }
  }
}
