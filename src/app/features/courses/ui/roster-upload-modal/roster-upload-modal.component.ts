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
import { I18nPort, TPipe } from '../../../../core/i18n';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  CSV_FILE_EXTENSION,
  CSV_MAX_SIZE_BYTES,
  CSV_MIME_TYPES,
  CsvImportResult,
} from '../../data-access/csv-import.models';
import {
  ManualEnrollmentResult,
  RosterUploadChannel,
  RosterUploadOutcome,
  isValidInstitutionalEmail,
} from '../../data-access/roster-upload.models';
import { RosterUploadError, RosterUploadService } from '../../data-access/roster-upload.service';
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
    OverlayFocusDirective,
    CsvImportSummaryComponent,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericModal,
    GenericSpinner,
    GenericTabs,
    TPipe,
  ],
  template: `
    <generic-modal
      [closeLabel]="'common.actions.close' | t"
      [open]="true"
      [title]="'courses.rosterUpload.title' | t"
      [subtitle]="'courses.rosterUpload.subtitle' | t"
      size="lg"
      [dismissable]="!isAnyLoading()"
      (closed)="cancelled.emit()"
    >
      <div class="upload-body">
        <generic-tabs
          [tabs]="tabs()"
          [activeId]="channel()"
          (activeIdChange)="setChannel($event)"
        />

        @switch (channel()) {
          @case ('MANUAL') {
            <form class="panel" (submit)="submitManual($event)" novalidate>
              @if (manualState() === 'error' && manualError()) {
                <generic-callout
                  tone="danger"
                  [title]="'courses.rosterUpload.manualErrorTitle' | t"
                >
                  <p>{{ manualError() }}</p>
                </generic-callout>
              }
              @if (manualState() === 'success') {
                <generic-callout [tone]="manualCalloutTone()" [title]="manualCalloutTitle() | t">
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
                [label]="'courses.rosterUpload.email' | t"
                type="email"
                [placeholder]="'courses.rosterUpload.emailPlaceholder' | t"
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
                  {{ 'courses.common.cancel' | t }}
                </generic-button>
                <generic-button type="submit" variant="primary" [disabled]="isManualLoading()">
                  {{
                    (isManualLoading() ? 'courses.rosterUpload.adding' : 'courses.rosterUpload.add')
                      | t
                  }}
                </generic-button>
              </div>
            </form>
          }

          @case ('CSV') {
            <div class="panel">
              @if (csvState() === 'error' && csvError()) {
                <generic-callout tone="danger" [title]="'courses.rosterUpload.csvErrorTitle' | t">
                  <p>{{ csvError() }}</p>
                </generic-callout>
              }
              @if (csvState() === 'success') {
                <generic-callout
                  tone="success"
                  [title]="'courses.rosterUpload.csvSuccessTitle' | t"
                >
                  <p>{{ csvSuccess() }}</p>
                </generic-callout>
              }

              <label
                class="dropzone"
                [class.dragging]="isDragging()"
                [class.has-file]="selectedFile() !== null"
                (dragover)="onDragOver($event)"
                (dragleave)="isDragging.set(false)"
                (drop)="onDropped($event)"
              >
                <input
                  class="sr-only"
                  type="file"
                  [accept]="csvAccept"
                  [disabled]="isCsvLoading()"
                  (change)="onFilePicked($event)"
                />
                @if (selectedFile(); as file) {
                  <strong>{{ file.name }}</strong>
                  <span>{{ fileSizeLabel(file) }}</span>
                } @else {
                  <strong>{{ 'courses.rosterUpload.dropTitle' | t }}</strong>
                  <span>{{ 'courses.rosterUpload.dropHint' | t }}</span>
                }
              </label>

              @if (fileError()) {
                <generic-callout tone="gold" [title]="'courses.rosterUpload.fileErrorTitle' | t">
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
                  {{ 'courses.common.cancel' | t }}
                </generic-button>
                <generic-button
                  variant="primary"
                  [disabled]="isCsvLoading() || !selectedFile()"
                  (click)="submitCsv()"
                >
                  {{
                    (isCsvLoading()
                      ? 'courses.rosterUpload.processing'
                      : 'courses.rosterUpload.upload'
                    ) | t
                  }}
                </generic-button>
              </div>
            </div>
          }
        }

        @if (channel() === 'CSV' && isCsvLoading()) {
          <div class="busy" aria-live="polite">
            <generic-spinner size="sm" [label]="'courses.rosterUpload.processingCsv' | t" />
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
    .dropzone {
      position: relative;
      display: grid;
      justify-items: center;
      gap: 0.35rem;
      padding: 1.5rem 1rem;
      border: 2px dashed var(--tpi-border);
      border-radius: 8px;
      background: var(--tpi-surface-alt);
      text-align: center;
      cursor: pointer;
    }
    .dropzone.dragging {
      border-color: var(--tpi-primary);
    }
    .dropzone.has-file {
      border-style: solid;
      border-color: var(--tpi-primary);
    }
    .dropzone:focus-within {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }
    .dropzone input.sr-only {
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
      color: var(--tpi-text-secondary);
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
  private readonly facade = inject(CohortContextFacade);
  private readonly i18n = inject(I18nPort);

  /** Cohort the students will be added to; falls back to the active context. */
  readonly cohortId = input<string>();

  /** Emitted once a channel succeeds, so the roster can reload. */
  readonly completed = output<RosterUploadOutcome>();

  /** Emitted when the professor dismisses the modal. */
  readonly cancelled = output<void>();

  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'CSV', label: this.i18n.t('courses.rosterUpload.tabs.CSV'), icon: 'upload' },
      { id: 'MANUAL', label: this.i18n.t('courses.rosterUpload.tabs.MANUAL'), icon: 'user' },
    ];
  });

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

  readonly isReadOnly = this.facade.isReadOnly;
  readonly isAnyLoading = computed(() => this.isManualLoading() || this.isCsvLoading());

  /** Whether the last manual enrollment was skipped as a duplicate. */
  readonly wasManualDuplicate = computed(() => (this.manualResult()?.duplicateCount ?? 0) > 0);

  /** A duplicate is informative rather than successful, so it warns instead. */
  readonly manualCalloutTone = computed<'success' | 'gold'>(() =>
    this.wasManualDuplicate() ? 'gold' : 'success',
  );

  /** i18n key of the manual result callout title. */
  readonly manualCalloutTitle = computed(() =>
    this.wasManualDuplicate()
      ? 'courses.rosterUpload.duplicateTitle'
      : 'courses.rosterUpload.addedTitle',
  );

  private get effectiveCohortId(): string {
    return this.cohortId() ?? this.facade.cohort()?.id ?? '';
  }

  setChannel(channel: string): void {
    if (channel !== 'MANUAL' && channel !== 'CSV') return;
    this.channel.set(channel);
  }

  setEmail(value: string): void {
    this.email.set(value);
    if (this.emailError()) this.emailError.set('');
  }

  /** Client-side guard so an obvious typo never becomes a request. */
  submitManual(event: Event): void {
    event.preventDefault();
    if (this.isManualLoading()) return;

    const email = this.email().trim();
    if (!email) {
      this.emailError.set(this.i18n.t('courses.rosterUpload.emailRequired'));
      return;
    }
    if (!isValidInstitutionalEmail(email)) {
      this.emailError.set(this.i18n.t('courses.rosterUpload.emailInvalid'));
      return;
    }
    if (this.isReadOnly()) {
      this.manualState.set('error');
      this.manualError.set(this.i18n.t('courses.rosterUpload.noPermission'));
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
            this.manualSuccess.set(this.i18n.t('courses.rosterUpload.duplicate', { email }));
          } else {
            this.manualSuccess.set(this.i18n.t('courses.rosterUpload.added', { email }));
          }
          // Emitted for duplicates too: the counters travel with it so the page
          // can skip the refetch when nothing was actually written.
          this.completed.emit({ channel: 'MANUAL', email, result });
        },
        error: (error: unknown) => {
          this.manualState.set('error');
          this.manualError.set(
            error instanceof RosterUploadError
              ? error.message
              : this.i18n.t('courses.rosterErrors.addStudent'),
          );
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
      this.fileError.set(this.i18n.t('courses.rosterUpload.extension'));
      return;
    }
    if (file.size > CSV_MAX_SIZE_BYTES) {
      this.selectedFile.set(null);
      this.fileError.set(this.i18n.t('courses.rosterUpload.tooLarge'));
      return;
    }
    this.selectedFile.set(file);
  }

  submitCsv(): void {
    const file = this.selectedFile();
    if (!file || this.isCsvLoading()) return;

    if (this.isReadOnly()) {
      this.csvState.set('error');
      this.csvError.set(this.i18n.t('courses.rosterUpload.noPermission'));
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
            this.i18n.t('courses.rosterUpload.processed', {
              processed: result.processedCount,
              added: result.addedCount,
            }),
          );
          this.completed.emit({ channel: 'CSV', result });
        },
        error: (error: unknown) => {
          this.csvState.set('error');
          this.csvError.set(
            error instanceof RosterUploadError
              ? error.message
              : this.i18n.t('courses.rosterUpload.csvFailed'),
          );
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
  }
}
