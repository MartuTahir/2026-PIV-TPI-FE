import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { finalize } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericModal,
  GenericSpinner,
  GenericTabItem,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { BLOB_SAVER } from '../../data-access/blob-saver';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  CSV_FILE_EXTENSION,
  CSV_MAX_SIZE_BYTES,
  CSV_MIME_TYPES,
  CSV_TEMPLATE_FILE_NAME,
  CsvImportResult,
} from '../../data-access/csv-import.models';
import { CsvImportService } from '../../data-access/csv-import.service';
import {
  ManualEnrollmentResult,
  RosterUploadChannel,
  RosterUploadOutcome,
  isValidInstitutionalEmail,
} from '../../data-access/roster-upload.models';
import { RosterUploadService } from '../../data-access/roster-upload.service';
import { CsvImportSummaryComponent } from '../csv-import-summary/csv-import-summary.component';

/**
 * Outcome of a channel attempt, kept apart from its loading flag: a `finalize`
 * that reset a single state would wipe the success or error the handler just
 * set, so busy-ness lives in its own signal.
 */
type ChannelState = 'idle' | 'success' | 'error';

/**
 * Shared roster upload modal: lets the professor alternate between manual
 * enrollment (one institutional email at a time) and CSV import (whole file),
 * keeping the two channels' validation and feedback independent.
 */
@Component({
  selector: 'app-roster-upload-modal',
  standalone: true,
  imports: [
    CsvImportSummaryComponent,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericModal,
    GenericSpinner,
    GenericTabs,
    OverlayFocusDirective,
  ],
  template: `
    <generic-modal
      [open]="!csvSummary()"
      title="Cargar padrón de alumnos"
      subtitle="Elegí cómo querés sumar alumnos a esta cohorte."
      tone="cyan"
      size="lg"
      [dismissable]="!isAnyLoading()"
      (closed)="cancelled.emit()"
    >
      <div class="upload-body">
        <generic-tabs [tabs]="tabs" [activeId]="channel()" (activeIdChange)="setChannel($event)" />

        @switch (channel()) {
          @case ('MANUAL') {
            <form class="panel" (submit)="submitManual($event)" novalidate>
              @if (manualState() === 'error' && manualError()) {
                <generic-callout tone="red" title="No se pudo agregar el alumno">
                  <p>{{ manualError() }}</p>
                </generic-callout>
              }
              @if (manualState() === 'success') {
                <generic-callout [tone]="manualCalloutTone()" [title]="manualCalloutTitle()">
                  <p>{{ manualSuccess() }}</p>
                  @if (manualResult(); as result) {
                    @if (result.errors.length > 0) {
                      <ul class="detail-list">
                        @for (error of result.errors; track error.rowNumber) {
                          <li>{{ error.message }}</li>
                        }
                      </ul>
                    }
                  }
                </generic-callout>
              }

              <generic-input
                label="Email institucional"
                type="email"
                placeholder="nombre.apellido@academia.utn.edu.ar"
                [value]="email()"
                [error]="emailError()"
                [disabled]="isManualLoading()"
                (valueChange)="setEmail($event)"
              />

              <div class="actions">
                <generic-button
                  type="button"
                  variant="ghost"
                  [disabled]="isManualLoading()"
                  (click)="cancelled.emit()"
                >
                  Cancelar
                </generic-button>
                <generic-button type="submit" variant="cyan" [disabled]="isManualLoading()">
                  {{ isManualLoading() ? 'Agregando...' : 'Agregar alumno' }}
                </generic-button>
              </div>
            </form>
          }

          @case ('CSV') {
            <div class="panel">
              <div class="template-bar">
                <span class="template-label">Plantilla oficial:</span>
                <generic-button
                  type="button"
                  variant="ghost"
                  size="sm"
                  [disabled]="isCsvLoading() || isDownloadingTemplate()"
                  (click)="downloadTemplate()"
                >
                  {{ isDownloadingTemplate() ? 'Descargando...' : 'Descargar plantilla CSV' }}
                </generic-button>
              </div>

              @if (templateError()) {
                <generic-callout tone="red" title="Error al descargar plantilla">
                  <p>{{ templateError() }}</p>
                </generic-callout>
              }

              @if (csvState() === 'error' && csvError()) {
                <generic-callout tone="red" title="No se pudo procesar el archivo">
                  <p>{{ csvError() }}</p>
                </generic-callout>
              }
              @if (csvState() === 'success') {
                <generic-callout tone="green" title="Archivo procesado">
                  <p>{{ csvSuccess() }}</p>
                </generic-callout>
              }

              <label
                class="dropzone"
                [class.dragging]="isDragging()"
                [class.has-file]="selectedFile() !== null"
                tabindex="0"
                (keydown.enter)="fileInput.click()"
                (keydown.space)="$event.preventDefault(); fileInput.click()"
              >
                <input
                  #fileInput
                  type="file"
                  class="sr-only-input"
                  [accept]="csvAccept"
                  [disabled]="isCsvLoading()"
                  (change)="onFilePicked($event)"
                  (dragover)="onDragOver($event)"
                  (dragleave)="isDragging.set(false)"
                  (drop)="onDropped($event)"
                />
                @if (selectedFile(); as file) {
                  <strong>{{ file.name }}</strong>
                  <span>{{ fileSizeLabel(file) }}</span>
                } @else {
                  <strong>Arrastrá el archivo CSV acá</strong>
                  <span>o hacé clic para elegirlo. Solo se aceptan archivos .csv (máx 5 MB).</span>
                }
              </label>

              @if (fileError()) {
                <generic-callout tone="gold" title="Revisá el archivo">
                  <p>{{ fileError() }}</p>
                </generic-callout>
              }

              <div class="actions">
                <generic-button
                  type="button"
                  variant="ghost"
                  [disabled]="isCsvLoading()"
                  (click)="cancelled.emit()"
                >
                  Cancelar
                </generic-button>
                <generic-button
                  variant="cyan"
                  [disabled]="isCsvLoading() || !selectedFile()"
                  (click)="submitCsv()"
                >
                  {{ isCsvLoading() ? 'Procesando...' : 'Subir padrón' }}
                </generic-button>
              </div>
            </div>
          }
        }

        @if (channel() === 'CSV' && isCsvLoading()) {
          <div class="busy" aria-live="polite">
            <generic-spinner size="sm" label="Procesando el archivo CSV..." />
          </div>
        }
      </div>
    </generic-modal>

    @if (csvSummary(); as summary) {
      <app-csv-import-summary [result]="summary" [open]="true" (closed)="closeCsvSummary()" />
    }
  `,
  styles: `
    .upload-body {
      display: grid;
      gap: 1rem;
    }
    .panel {
      display: grid;
      gap: 1rem;
    }
    .template-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.5rem 0.75rem;
      border: 1px solid var(--border-subtle);
      border-radius: 6px;
      background: var(--bg-surface-alt, var(--bg-surface));
    }
    .template-label {
      font-size: 0.85rem;
      color: var(--text-muted);
    }
    .dropzone {
      display: grid;
      justify-items: center;
      gap: 0.35rem;
      padding: 1.5rem 1rem;
      border: 2px dashed var(--border-subtle);
      border-radius: 8px;
      background: var(--bg-surface-alt, var(--bg-surface));
      text-align: center;
      cursor: pointer;
      position: relative;
    }
    .dropzone:focus-visible,
    .dropzone:focus-within {
      outline: 2px solid var(--accent-primary, #62ddbd);
      outline-offset: 2px;
    }
    .dropzone.dragging {
      border-color: var(--accent-secondary);
    }
    .dropzone.has-file {
      border-style: solid;
      border-color: var(--accent-primary, #62ddbd);
    }
    .sr-only-input {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }
    .dropzone span {
      color: var(--text-muted);
      font-size: 0.82rem;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.6rem;
    }
    .detail-list {
      margin: 0.5rem 0 0;
      padding-left: 1.25rem;
      font-size: 0.85rem;
    }
    .busy {
      display: flex;
      justify-content: center;
      padding: 0.5rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RosterUploadModalComponent {
  private readonly uploadService = inject(RosterUploadService);
  private readonly csvImportService = inject(CsvImportService, { optional: true });
  private readonly facade = inject(CohortContextFacade, { optional: true });
  private readonly blobSaver = inject(BLOB_SAVER, { optional: true });

  /** Cohort the students will be added to; falls back to the active context. */
  readonly cohortId = input<string>();

  /** Emitted once a channel succeeds, so the roster can reload. */
  readonly completed = output<RosterUploadOutcome>();

  /** Emitted when the professor dismisses the modal. */
  readonly cancelled = output<void>();

  readonly tabs: GenericTabItem[] = [
    { id: 'CSV', label: 'CSV', icon: 'upload' },
    { id: 'MANUAL', label: 'Manual', icon: 'user' },
  ];

  readonly channel = signal<RosterUploadChannel>('CSV');
  readonly email = signal('');
  readonly emailError = signal('');
  readonly manualState = signal<ChannelState>('idle');
  readonly isManualLoading = signal(false);
  readonly manualError = signal('');
  readonly manualSuccess = signal('');

  /**
   * Metrics of the last manual enrollment, kept so a duplicate can be told
   * apart from an actual alta: the backend answers 200 for both.
   */
  readonly manualResult = signal<ManualEnrollmentResult | null>(null);

  readonly selectedFile = signal<File | null>(null);
  readonly fileError = signal('');
  readonly csvState = signal<ChannelState>('idle');
  readonly isCsvLoading = signal(false);
  readonly csvError = signal('');
  readonly csvSuccess = signal('');
  readonly isDragging = signal(false);

  /** Template download states */
  readonly isDownloadingTemplate = signal(false);
  readonly templateError = signal('');

  /**
   * Metrics of the last completed CSV import, shown in the summary modal.
   *
   * Stays null while idle so the summary never renders for the manual channel,
   * which has no processing metrics to report.
   */
  readonly csvSummary = signal<CsvImportResult | null>(null);

  /**
   * Whether a completed import added students, which is the only case where the
   * roster listing behind this modal needs to be refetched.
   */
  readonly hasAddedStudents = computed(() => (this.csvSummary()?.addedCount ?? 0) > 0);

  /** Restricts the picker to CSV files, as the DoD requires. */
  readonly csvAccept = CSV_MIME_TYPES;

  readonly isReadOnly = computed(() => this.facade?.isReadOnly() ?? false);
  readonly isAnyLoading = computed(
    () => this.isManualLoading() || this.isCsvLoading() || this.isDownloadingTemplate(),
  );

  /** Whether the last manual enrollment was skipped as a duplicate. */
  readonly wasManualDuplicate = computed(() => (this.manualResult()?.duplicateCount ?? 0) > 0);

  /** A duplicate is informative rather than successful, so it warns instead. */
  readonly manualCalloutTone = computed<'green' | 'gold'>(() =>
    this.wasManualDuplicate() ? 'gold' : 'green',
  );

  readonly manualCalloutTitle = computed(() =>
    this.wasManualDuplicate() ? 'El alumno ya estaba en el padrón' : 'Alumno agregado',
  );

  private get effectiveCohortId(): string {
    return this.cohortId() ?? this.facade?.cohort()?.id ?? '';
  }

  setChannel(channel: string): void {
    if (channel !== 'MANUAL' && channel !== 'CSV') return;
    this.channel.set(channel);
  }

  setEmail(value: string): void {
    this.email.set(value);
    if (this.emailError()) this.emailError.set('');
  }

  downloadTemplate(): void {
    const id = this.effectiveCohortId;
    if (!id || !this.csvImportService || this.isDownloadingTemplate()) return;

    this.isDownloadingTemplate.set(true);
    this.templateError.set('');

    this.csvImportService
      .downloadTemplate(id)
      .pipe(finalize(() => this.isDownloadingTemplate.set(false)))
      .subscribe({
        next: blob => {
          if (this.blobSaver) {
            this.blobSaver(blob, CSV_TEMPLATE_FILE_NAME);
          }
        },
        error: (err: unknown) => {
          const msg = err instanceof Error ? err.message : 'No se pudo descargar la plantilla CSV.';
          this.templateError.set(msg);
        },
      });
  }

  /** Client-side guard so an obvious typo never becomes a request. */
  submitManual(event: Event): void {
    event.preventDefault();
    if (this.isManualLoading()) return;

    const email = this.email().trim();
    if (!email) {
      this.emailError.set('Ingresá el email institucional del alumno.');
      return;
    }
    if (!isValidInstitutionalEmail(email)) {
      this.emailError.set('El email institucional no tiene un formato válido.');
      return;
    }
    if (this.isReadOnly()) {
      this.manualState.set('error');
      this.manualError.set('No tenés permisos de edición en esta cohorte.');
      return;
    }

    this.emailError.set('');
    this.manualState.set('idle');
    this.isManualLoading.set(true);
    this.manualError.set('');
    this.manualSuccess.set('');
    this.manualResult.set(null);

    this.uploadService
      .enrollManually(this.effectiveCohortId, { institutionalEmail: email })
      .pipe(finalize(() => this.isManualLoading.set(false)))
      .subscribe({
        next: result => {
          this.manualResult.set(result);
          this.manualState.set('success');
          this.email.set('');
          if ((result.duplicateCount ?? 0) > 0) {
            this.manualSuccess.set(
              `${email} ya estaba en el padrón de la cohorte, así que no se agregó de nuevo.`,
            );
          } else {
            this.manualSuccess.set(`Se agregó ${email} al padrón de la cohorte.`);
          }
          // Emitted for duplicates too: the counters travel with it so the page
          // can skip the refetch when nothing was actually written.
          this.completed.emit({ channel: 'MANUAL', email, result });
        },
        error: (error: Error) => {
          this.manualState.set('error');
          this.manualError.set(error.message);
        },
      });
  }

  onFilePicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (file) this.acceptFile(file);
    input.value = '';
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(true);
  }

  onDropped(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(false);
    const file = event.dataTransfer?.files?.[0] ?? null;
    if (file) this.acceptFile(file);
  }

  /**
   * Validates the dropped or picked file before it can be submitted.
   *
   * The picker already restricts the extension, but a drag & drop bypasses
   * `accept`, so the check is repeated here.
   */
  acceptFile(file: File): void {
    this.fileError.set('');
    this.csvState.set('idle');
    this.csvSuccess.set('');
    this.csvError.set('');

    if (!file.name.toLowerCase().endsWith(CSV_FILE_EXTENSION)) {
      this.selectedFile.set(null);
      this.fileError.set('El archivo debe tener extensión .csv.');
      return;
    }
    if (file.size > CSV_MAX_SIZE_BYTES) {
      this.selectedFile.set(null);
      this.fileError.set('El archivo supera el máximo de 5 MB.');
      return;
    }
    this.selectedFile.set(file);
  }

  submitCsv(): void {
    const file = this.selectedFile();
    if (!file || this.isCsvLoading()) return;

    if (this.isReadOnly()) {
      this.csvState.set('error');
      this.csvError.set('No tenés permisos de edición en esta cohorte.');
      return;
    }

    this.csvState.set('idle');
    this.isCsvLoading.set(true);
    this.csvError.set('');
    this.csvSuccess.set('');

    this.uploadService
      .importCsv(this.effectiveCohortId, file)
      .pipe(finalize(() => this.isCsvLoading.set(false)))
      .subscribe({
        next: result => {
          this.csvState.set('success');
          this.csvSummary.set(result);
          this.csvSuccess.set(
            `Se procesaron ${result.processedCount} filas y se agregaron ${result.addedCount} alumnos.`,
          );
          this.completed.emit({ channel: 'CSV', result });
        },
        error: (error: Error) => {
          this.csvState.set('error');
          this.csvError.set(error.message);
        },
      });
  }

  fileSizeLabel(file: File): string {
    return `${(file.size / 1024).toFixed(1)} KB`;
  }

  /**
   * Dismisses the metrics summary.
   *
   * The import itself already emitted `completed`, so closing the summary only
   * hides the numbers; it must not re-notify the roster.
   */
  closeCsvSummary(): void {
    this.csvSummary.set(null);
    this.cancelled.emit();
  }
}
