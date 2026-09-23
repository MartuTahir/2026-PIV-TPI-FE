import { ChangeDetectionStrategy, Component, InjectionToken, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';

import { CsvImportResult, CSV_TEMPLATE_FILE_NAME } from '../../data-access/csv-import.models';
import { CsvImportService } from '../../data-access/csv-import.service';
import { CsvImportPanelComponent } from '../../ui/csv-import-panel/csv-import-panel.component';
import { CsvImportSummaryComponent } from '../../ui/csv-import-summary/csv-import-summary.component';

/** Saves a Blob as a local file using an anchor download. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/** Injection token so tests can swap the Blob->file persistence strategy. */
export const BLOB_SAVER = new InjectionToken<(blob: Blob, filename: string) => void>('BlobSaver', {
  factory: (): ((blob: Blob, filename: string) => void) => saveBlob,
});

/**
 * Container page for the CSV roster import workflow: downloads the template
 * and sends the completed CSV file to the backend.
 */
@Component({
  selector: 'app-csv-import-page',
  standalone: true,
  imports: [CsvImportPanelComponent, CsvImportSummaryComponent],
  template: `
    <section class="import-page">
      <header class="page-header">
        <h1>Importar padrón CSV</h1>
        <p>Desde acá podés descargar la plantilla y enviar el padrón completado al sistema.</p>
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
      display: grid;
      gap: 1.5rem;
      max-width: 48rem;
      margin: 0 auto;
    }

    .page-header {
      display: grid;
      gap: 0.5rem;
    }

    .page-header h1 {
      margin: 0;
      color: var(--text-primary);
      font-family: var(--font-retro);
      font-size: clamp(1.5rem, 4vw, 2.25rem);
    }

    .page-header p {
      margin: 0;
      color: var(--text-muted);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CsvImportPageComponent {
  private readonly service = inject(CsvImportService);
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
}
