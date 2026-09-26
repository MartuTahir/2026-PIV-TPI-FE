import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import { GenericButton } from '@2026-p4-fe/ui';

import { BLOB_SAVER } from '../../data-access/blob-saver';
import { CsvImportResult, CSV_TEMPLATE_FILE_NAME } from '../../data-access/csv-import.models';
import { CsvImportService } from '../../data-access/csv-import.service';
import { CsvImportPanelComponent } from '../../ui/csv-import-panel/csv-import-panel.component';
import { CsvImportSummaryComponent } from '../../ui/csv-import-summary/csv-import-summary.component';

/**
 * Container page for the CSV roster import workflow: downloads the template
 * and sends the completed CSV file to the backend.
 */
@Component({
  selector: 'app-csv-import-page',
  standalone: true,
  imports: [CsvImportPanelComponent, CsvImportSummaryComponent, GenericButton],
  template: `
    <section class="import-page">
      <span class="pixel tl" aria-hidden="true"></span>
      <span class="pixel tr" aria-hidden="true"></span>
      <span class="pixel bl" aria-hidden="true"></span>
      <span class="pixel br" aria-hidden="true"></span>

      <header class="page-header">
        <div class="page-titles">
          <h1>Importar padrón CSV</h1>
          <p>Desde acá podés descargar la plantilla y enviar el padrón completado al sistema.</p>
        </div>
        <generic-button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Cerrar ventana de importación de padrones"
          (click)="closeWindow()"
        >
          Cerrar
        </generic-button>
      </header>

      <app-csv-import-panel
        [submitting]="isBusy()"
        [errorMessage]="errorMessage()"
        [successMessage]="successMessage()"
        (downloadTemplate)="downloadTemplate()"
        (uploadFile)="submitRoster($event)"
      />

      @if (importResult(); as result) {
        <app-csv-import-summary
          [result]="result"
          [open]="isSummaryOpen()"
          (openChange)="isSummaryOpen.set($event)"
          (closed)="closeSummary()"
        />
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
    }

    .import-page {
      position: relative;
      display: grid;
      gap: 1.5rem;
      max-width: 48rem;
      margin: 0 auto;
      padding: 1.5rem;
      border: 2px solid var(--accent-secondary, #2eb7c9);
      border-radius: 6px;
      background: color-mix(in srgb, var(--bg-surface, #f5f1e8) 88%, transparent);
      -webkit-backdrop-filter: blur(6px);
      backdrop-filter: blur(6px);
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.18);
    }

    .pixel {
      position: absolute;
      width: 6px;
      height: 6px;
      background: var(--accent-secondary, #2eb7c9);
    }

    .tl {
      top: -3px;
      left: -3px;
    }

    .tr {
      top: -3px;
      right: -3px;
    }

    .bl {
      bottom: -3px;
      left: -3px;
    }

    .br {
      bottom: -3px;
      right: -3px;
    }

    .page-header {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1.5rem;
      padding-bottom: 1rem;
      border-bottom: 1px solid var(--border-subtle, #c4b396);
    }

    .page-titles {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .page-header h1 {
      margin: 0;
      color: var(--accent-secondary, #2eb7c9);
      font-family: var(--font-retro);
      font-size: clamp(1.5rem, 4vw, 2.25rem);
    }

    .page-header p {
      margin: 0;
      color: var(--text-muted);
    }

    @media (max-width: 40rem) {
      .page-header {
        align-items: stretch;
        flex-direction: column;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CsvImportPageComponent {
  private readonly service = inject(CsvImportService);
  private readonly router = inject(Router);
  private readonly persistBlob = inject(BLOB_SAVER);

  /** True while a download or an upload request is in flight. */
  readonly isBusy = signal(false);

  /** Error message shown when the download or the import fails. */
  readonly errorMessage = signal('');

  /** Success message shown after a completed import. */
  readonly successMessage = signal('');

  /** Last import result, used to feed the summary modal. */
  readonly importResult = signal<CsvImportResult | null>(null);

  /** Whether the import summary modal is visible. */
  readonly isSummaryOpen = signal(false);

  downloadTemplate(): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    this.isBusy.set(true);

    this.service
      .downloadTemplate()
      .pipe(finalize(() => this.isBusy.set(false)))
      .subscribe({
        next: blob => this.persistBlob(blob, CSV_TEMPLATE_FILE_NAME),
        error: (error: Error) => {
          this.errorMessage.set(error.message || 'No se pudo descargar la plantilla.');
        },
      });
  }

  submitRoster(file: File): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    this.isBusy.set(true);

    this.service
      .importRoster(file)
      .pipe(finalize(() => this.isBusy.set(false)))
      .subscribe({
        next: result => {
          this.importResult.set(result);
          this.isSummaryOpen.set(true);
          this.successMessage.set(
            `Se procesaron ${result.processedCount} filas (${result.addedCount} agregadas).`,
          );
        },
        error: (error: Error) => {
          this.errorMessage.set(error.message || 'No se pudo enviar el padrón.');
        },
      });
  }

  /** Hides the import summary modal. */
  closeSummary(): void {
    this.isSummaryOpen.set(false);
  }

  /** Closes the import window navigating back to the course list. */
  closeWindow(): void {
    void this.router.navigate(['/courses']);
  }
}
