import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';

import { GenericButton, GenericCallout, GenericModal, GenericStat, Tone } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

import { CsvImportResult } from '../../data-access/csv-import.models';

import { TPipe } from '../../../../core/i18n';
interface SummaryMetric {
  label: string;
  value: number;
  tone: Tone;
}

/**
 * Presentational modal that summarizes the result of a CSV roster import:
 * the standard processing metrics (processed, added, duplicates and rejected)
 * and the textual list of omitted rows with their row number and reason.
 *
 * The omitted list carries both rejected and duplicated rows, since the backend
 * reports them in the same `errors` array and the professor cares about which
 * lines of the file did not land.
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
  imports: [TPipe, OverlayFocusDirective, GenericButton, GenericCallout, GenericModal, GenericStat],
  template: `
    <generic-modal
      [(open)]="open"
      [title]="'courses.csvSummary.resultadoDeLaImportacion' | t"
      [subtitle]="'courses.csvSummary.resumenDelPadronProcesadoPor' | t"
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
          <h3 id="summary-metrics-title">{{ 'courses.csvSummary.metricas' | t }}</h3>
          <div class="metrics-grid">
            @for (metric of metrics(); track metric.label) {
              <generic-stat [label]="metric.label" [value]="metric.value" [tone]="metric.tone" />
            }
          </div>
        </section>

        @if (skippedRows().length > 0) {
          <section class="rejected" aria-labelledby="summary-rejected-title">
            <h3 id="summary-rejected-title">
              {{ 'courses.csvSummary.filasOmitidasLength' | t: { length: skippedRows().length } }}
            </h3>
            <ol class="rejected-list">
              @for (error of skippedRows(); track $index) {
                <li>
                  <strong>
                    {{ 'courses.csvSummary.filaRownumber' | t: { rowNumber: error.rowNumber } }}
                  </strong>
                  : {{ error.message }}
                </li>
              }
            </ol>
          </section>
        }
      </div>

      <div footer class="summary-actions">
        <generic-button type="button" variant="secondary" (click)="dismiss()">
          {{ 'courses.csvSummary.cerrar' | t }}
        </generic-button>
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
  readonly open = model(false);

  /** Emitted when the user dismisses the modal through its close affordance. */
  readonly closed = output<void>();

  /**
   * Dismisses the summary from the footer button.
   *
   * Mutating `open` alone would leave the host out of sync, because `GenericModal`
   * only emits `closed` for its own affordances (close button, backdrop, Escape).
   * Setting the model and emitting keep the host's summary state cleared.
   */
  dismiss(): void {
    this.open.set(false);
    this.closed.emit();
  }

  readonly metrics = computed<SummaryMetric[]>(() => {
    const { processedCount, addedCount, duplicateCount, rejectedCount } = this.result();
    return [
      { label: 'Procesados', value: processedCount, tone: 'neutral' },
      { label: 'Agregados', value: addedCount, tone: 'success' },
      { label: 'Duplicados', value: duplicateCount, tone: 'gold' },
      { label: 'Rechazados', value: rejectedCount, tone: 'danger' },
    ];
  });

  /**
   * Rows that were not added, with their cause. The heading counts them all
   * rather than only the rejected ones, because duplicates are skipped rows too.
   */
  readonly skippedRows = computed(() => this.result().errors);

  readonly hasWarnings = computed(
    () => this.result().duplicateCount > 0 || this.result().rejectedCount > 0,
  );

  readonly hasRejected = computed(() => this.result().rejectedCount > 0);

  readonly calloutTone = computed(() => (this.hasRejected() ? 'danger' : 'gold'));

  readonly calloutTitle = computed(() =>
    this.hasRejected() ? 'Hubo filas rechazadas' : 'Se detectaron filas duplicadas',
  );

  readonly calloutBody = computed(() => {
    const details: string[] = [];
    if (this.result().rejectedCount > 0) {
      details.push(`${this.result().rejectedCount} rechazada(s)`);
    }
    if (this.result().duplicateCount > 0) {
      details.push(`${this.result().duplicateCount} duplicada(s)`);
    }
    return `El padrón se procesó con ${details.join(' y ')}. Revisá el detalle a continuación.`;
  });
}
