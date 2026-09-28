import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import { GenericButton, GenericCallout, GenericImportButton } from '@2026-p4-fe/ui';

import {
  CSV_FILE_EXTENSION,
  CSV_MAX_SIZE_BYTES,
  CSV_MIME_TYPES,
} from '../../data-access/csv-import.models';

/** Whether the picked file is a CSV file (case-insensitive extension check). */
export function isCsvFile(file: File): boolean {
  return file.name.trim().toLowerCase().endsWith(CSV_FILE_EXTENSION);
}

/** Whether the picked file is within the accepted upload size. */
export function isWithinSizeLimit(file: File): boolean {
  return file.size <= CSV_MAX_SIZE_BYTES;
}

/**
 * Presentational panel that lets the user download the CSV roster template,
 * pick the completed CSV file and confirm its submission to the backend.
 *
 * Accessibility notes:
 * - The download button and the import trigger are native, focusable buttons,
 *   so Tab + Enter/Space work without any JavaScript glue.
 * - The staging step surfaces a labelled "Enviar" button instead of submitting
 *   on drag-and-drop, keeping the whole flow keyboard operable.
 * - Messages use an `aria-live` region so assistive technologies announce them.
 */
@Component({
  selector: 'app-csv-import-panel',
  standalone: true,
  imports: [GenericButton, GenericCallout, GenericImportButton],
  template: `
    <section class="import-panel" aria-labelledby="import-panel-title">
      <h2 id="import-panel-title">Importar padrón de estudiantes</h2>
      <p class="intro" id="import-panel-intro">
        Descargá la plantilla CSV, completala y subí el archivo para enviarlo al sistema.
      </p>

      <div class="controls" role="group" aria-labelledby="import-panel-title">
        <div class="control">
          <span class="control-label" id="template-download-label">Plantilla</span>
          <generic-button
            type="button"
            variant="cyan"
            [disabled]="submitting()"
            aria-labelledby="template-download-label"
            (click)="requestDownload()"
          >
            {{ submitting() ? 'Descargando...' : 'Descargar plantilla CSV' }}
          </generic-button>
        </div>

        <div class="control">
          <span class="control-label" id="roster-upload-label">Padrón completado</span>
          <generic-import-button
            [accept]="CSV_MIME_TYPES"
            [multiple]="false"
            label="Elegir archivo CSV"
            [disabled]="submitting()"
            aria-labelledby="roster-upload-label"
            (filesSelected)="onFilesSelected($event)"
          />
          <p class="hint">Solo archivos {{ CSV_FILE_EXTENSION }} (máximo 5 MB).</p>
        </div>
      </div>

      <div aria-live="polite" class="status-region">
        @if (selectionError()) {
          <generic-callout tone="red" title="Archivo no válido">
            <p>{{ selectionError() }}</p>
          </generic-callout>
        }

        @if (errorMessage()) {
          <generic-callout tone="red" title="No se pudo importar el padrón">
            <p>{{ errorMessage() }}</p>
          </generic-callout>
        }

        @if (successMessage()) {
          <generic-callout tone="green" title="Padrón importado">
            <p>{{ successMessage() }}</p>
          </generic-callout>
        }
      </div>

      @if (selectedFile(); as file) {
        <div class="staged">
          <p>
            Archivo seleccionado:
            <strong>{{ file.name }}</strong>
          </p>
          <generic-button
            type="button"
            variant="ghost"
            size="sm"
            class="clear-button"
            [disabled]="submitting()"
            (click)="clearSelection()"
          >
            Quitar
          </generic-button>

          <generic-button
            type="button"
            variant="cyan"
            [disabled]="submitting()"
            (click)="submitFile()"
          >
            {{ submitting() ? 'Enviando...' : 'Enviar padrón' }}
          </generic-button>
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .import-panel {
      display: grid;
      gap: 1.25rem;
      padding: 1.5rem;
      border: 1px solid var(--border-subtle);
      border-radius: 6px;
      background: var(--bg-surface);
    }

    h2 {
      margin: 0;
      color: var(--text-primary);
      font-family: var(--font-retro);
      font-size: 1.25rem;
    }

    .intro {
      margin: 0;
      color: var(--text-muted);
    }

    .controls {
      display: grid;
      gap: 1rem;
    }

    .control {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.75rem;
    }

    .control-label {
      min-width: 8rem;
      font-weight: 700;
      color: var(--text-primary);
    }

    .hint {
      margin: 0;
      flex-basis: 100%;
      color: var(--text-muted);
      font-size: 0.75rem;
    }

    .status-region {
      display: grid;
      gap: 0.75rem;
    }

    .staged {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 0.75rem;
      padding: 0.75rem 1rem;
      border: 1px solid var(--accent-secondary);
      border-radius: 4px;
      background: color-mix(in srgb, var(--accent-secondary) 8%, transparent);
    }

    .staged p {
      margin: 0;
      color: var(--text-primary);
    }

    .clear-button {
      margin-left: 0.5rem;
    }

    @media (max-width: 40rem) {
      .control {
        flex-direction: column;
        align-items: flex-start;
      }

      .staged {
        flex-direction: column;
        align-items: stretch;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CsvImportPanelComponent {
  /** Whether a download or an upload is currently in flight. */
  readonly submitting = input(false);

  /** Backend error message shown after a failed import or download. */
  readonly errorMessage = input('');

  /** Success message shown after a completed import. */
  readonly successMessage = input('');

  /** Emitted when the user requests the CSV template download. */
  readonly downloadTemplate = output<void>();

  /** Emitted with the confirmed CSV file that must be sent to the backend. */
  readonly uploadFile = output<File>();

  /** File staged by the user and waiting for confirmation. */
  readonly selectedFile = signal<File | null>(null);

  /** Local validation error for the picked file. */
  readonly selectionError = signal('');

  /** Accesible constant used by the template hint. */
  readonly CSV_FILE_EXTENSION = CSV_FILE_EXTENSION;

  /** Accepted MIME types, bound to the import button's native `accept` attribute. */
  readonly CSV_MIME_TYPES = CSV_MIME_TYPES;

  requestDownload(): void {
    if (this.submitting()) return;
    this.downloadTemplate.emit();
  }

  onFilesSelected(files: File[]): void {
    const file = files[0];
    if (!file) return;

    if (!isCsvFile(file)) {
      this.selectionError.set(`El archivo debe ser CSV${CSV_FILE_EXTENSION}.`);
      return;
    }
    if (!isWithinSizeLimit(file)) {
      this.selectionError.set('El archivo supera el tamaño máximo de 5 MB.');
      return;
    }

    this.selectionError.set('');
    this.selectedFile.set(file);
  }

  clearSelection(): void {
    this.selectedFile.set(null);
  }

  submitFile(): void {
    const file = this.selectedFile();
    if (!file || this.submitting()) return;
    this.uploadFile.emit(file);
  }
}
