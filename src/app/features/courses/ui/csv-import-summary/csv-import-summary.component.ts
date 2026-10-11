import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';

import { GenericButton, GenericCallout, GenericModal, GenericStat } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { CsvImportResult } from '../../data-access/csv-import.models';

interface SummaryMetric {
  label: string;
  value: number;
  tone: 'cyan' | 'magenta' | 'gold' | 'green' | 'red' | 'neutral';
}

/**
 * Presentational modal that summarizes the result of a CSV roster import:
 * the processing metrics (processed, added, duplicates and rejected) and the
 * textual list of rejected rows with their row number and reason.
 *
 * Accessibility notes:
 * - The rejected rows render as a native ordered list, so screen readers can
 *   announce each item verbatim (`Fila N: reason`).
 * - The metrics use labelled text values that are readable by assistive
 *   technologies without any extra interaction.
 */
@Component({
  selector: 'app-csv-import-summary',
  standalone: true,
  imports: [GenericButton, GenericCallout, GenericModal, GenericStat, OverlayFocusDirective],
  template: `
    <generic-modal
      [(open)]="open"
      title="Resultado de la importación"
      subtitle="Resumen del padrón procesado por el sistema."
      tone="cyan"
      size="lg"
      (closed)="closed.emit()"
    >
      <div class="summary">
        @if (hasWarnings()) {
          <generic-callout [tone]="calloutTone()" [title]="calloutTitle()">
            <p>{{ calloutBody() }}</p>
          </generic-callout>
        }

        <section class="metrics" aria-labelledby="summary-metrics-title">
          <h3 id="summary-metrics-title">Métricas</h3>
          <div class="metrics-grid">
            @for (metric of metrics(); track metric.label) {
              <generic-stat [label]="metric.label" [value]="metric.value" [tone]="metric.tone" />
            }
          </div>
        </section>

        @if (rejectedRows().length > 0) {
          <section class="rejected" aria-labelledby="summary-rejected-title">
            <h3 id="summary-rejected-title">Filas rechazadas ({{ rejectedRows().length }})</h3>
            <ol class="rejected-list">
              @for (error of rejectedRows(); track $index) {
                <li>
                  <strong>Fila {{ error.row }}</strong>
                  : {{ error.message }}
                </li>
              }
            </ol>
          </section>
        }
      </div>

      <div footer class="summary-actions">
        <generic-button type="button" variant="cyan" (click)="onClose()">Cerrar</generic-button>
      </div>
    </generic-modal>
  `,
  styles: `
    .summary {
      display: grid;
      gap: 1rem;
    }

    .summary p {
      margin: 0;
    }

    .metrics h3,
    .rejected h3 {
      margin: 0 0 0.5rem;
      font-family: var(--font-retro);
      font-size: 0.9rem;
      color: var(--text-primary);
    }

    .metrics-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
      gap: 0.75rem;
    }

    .rejected {
      padding: 0.75rem 1rem;
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
      background: var(--bg-surface-alt);
    }

    .rejected-list {
      display: grid;
      gap: 0.35rem;
      margin: 0;
      padding-left: 1.25rem;
      color: var(--text-primary);
    }

    .summary-actions {
      display: flex;
      justify-content: flex-end;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CsvImportSummaryComponent {
  /** Normalized result returned by the import endpoint. */
  readonly result = input.required<CsvImportResult>();

  /** Controls the visibility of the underlying modal. */
  readonly open = model(true);

  /** Emitted when the user dismisses the modal through its close affordance. */
  readonly closed = output<void>();

  onClose(): void {
    this.open.set(false);
    this.closed.emit();
  }

  readonly metrics = computed<SummaryMetric[]>(() => {
    const { processedCount, addedCount, rejectedCount } = this.result();
    const duplicates = this.result().duplicateCount ?? this.result().duplicatesCount ?? 0;
    return [
      { label: 'Procesados', value: processedCount, tone: 'neutral' },
      { label: 'Agregados', value: addedCount, tone: 'green' },
      { label: 'Duplicados', value: duplicates, tone: 'gold' },
      { label: 'Rechazados', value: rejectedCount, tone: 'red' },
    ];
  });

  /** Textual, screen-reader friendly list of rows rejected with their cause. */
  readonly rejectedRows = computed(() => this.result().errors);

  readonly hasWarnings = computed(() => {
    const duplicates = this.result().duplicateCount ?? this.result().duplicatesCount ?? 0;
    return duplicates > 0 || this.result().rejectedCount > 0;
  });

  readonly hasRejected = computed(() => this.result().rejectedCount > 0);

  readonly calloutTone = computed(() => (this.hasRejected() ? 'red' : 'gold'));

  readonly calloutTitle = computed(() =>
    this.hasRejected() ? 'Hubo filas rechazadas' : 'Se detectaron filas duplicadas',
  );

  readonly calloutBody = computed(() => {
    const details: string[] = [];
    if (this.result().rejectedCount > 0) {
      details.push(`${this.result().rejectedCount} rechazada(s)`);
    }
    const duplicates = this.result().duplicateCount ?? this.result().duplicatesCount ?? 0;
    if (duplicates > 0) {
      details.push(`${duplicates} duplicada(s)`);
    }
    return `El padrón se procesó con ${details.join(' y ')}. Revisá el detalle a continuación.`;
  });
}
