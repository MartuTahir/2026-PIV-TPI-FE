import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericImportButton,
  GenericModal,
  GenericSelect,
} from '@2026-p4-fe/ui';
import type { GenericSelectOption } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  HelpManual,
  HelpManualAudience,
  HelpManualFileRejection,
  HELP_MANUAL_AUDIENCES,
  formatFileSize,
  UploadHelpManualRequest,
  validateHelpManualFile,
} from '../../data-access/help-manuals.models';

/**
 * "Upload new version" dialog of a help manual.
 *
 * It takes the preselected audience (the one of the row it was opened from), the current manual
 * of that audience for the informative text, and the upload state and error (if any), which the
 * screen manages. It validates the type, size and content of the PDF on the client before
 * emitting the upload; while it uploads and indexes, the upload button is disabled and the
 * dialog cannot be dismissed. The chosen file can be previewed before uploading, or replaced.
 *
 * The focus stays trapped while it is open and goes back to the button that opened it
 * (`OverlayFocusDirective`, which applies by its
 * `generic-modal` selector to the modal of the template, so importing it is what turns it on).
 */
@Component({
  selector: 'app-help-manual-upload-modal',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericImportButton,
    GenericModal,
    GenericSelect,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './help-manual-upload-modal.component.html',
  styleUrl: './help-manual-upload-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelpManualUploadModalComponent {
  private readonly i18n = inject(I18nPort);

  /** Open/closed state of the dialog (bound from the screen). */
  readonly open = model<boolean>(false);
  /** Audience the dialog opens with; the operator can change it. */
  readonly audience = input.required<HelpManualAudience>();
  /** Current manual of that audience, for the informative text. */
  readonly manual = input<HelpManual | null>(null);
  /** While uploading and indexing: button disabled and no way out of the dialog. */
  readonly uploading = input<boolean>(false);
  /** Upload error already mapped to user text, or null. */
  readonly uploadError = input<string | null>(null);

  /** Emits the upload request (file + audience). */
  readonly uploadRequested = output<UploadHelpManualRequest>();
  /** Emits the chosen file so the screen previews it with its viewer. */
  readonly previewRequested = output<UploadHelpManualRequest>();

  readonly selectedAudience = signal<HelpManualAudience>('STUDENT');
  readonly selectedFile = signal<File | null>(null);
  readonly fileError = signal<string | null>(null);
  readonly dragging = signal(false);

  readonly audienceOptions = computed<GenericSelectOption[]>(() =>
    HELP_MANUAL_AUDIENCES.map(audience => ({
      value: audience,
      label: this.audienceDisplayName(audience),
    })),
  );

  constructor() {
    // Each time the dialog opens for another audience, the selector reflects it.
    effect(() => {
      this.selectedAudience.set(this.audience());
    });
  }

  /** Translated label of an audience, for the selector and the notices. */
  audienceDisplayName(audience: HelpManualAudience): string {
    return this.i18n.t(`organization.helpManuals.audience.${audience}.name`);
  }

  /** Dragging over the drop zone. */
  onDragOver(event: Event): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  /** Leaving the drop zone. */
  onDragLeave(): void {
    this.dragging.set(false);
  }

  /** Dropping one or more files: the first is taken and validated. */
  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const files = event.dataTransfer?.files;
    if (files?.length) this.pickFile(files[0]);
  }

  /** Picks a file from the native picker. */
  pickFiles(files: File[]): void {
    if (files.length) this.pickFile(files[0]);
  }

  /** Validates and keeps the chosen file, clearing previous errors. */
  private pickFile(file: File): void {
    const validation = validateHelpManualFile(file);
    this.selectedFile.set(validation.ok ? file : null);
    this.fileError.set(validation.ok ? null : this.rejectionText(validation.reason));
  }

  private rejectionText(reason: HelpManualFileRejection): string {
    const key = { size: 'tooLarge', type: 'invalidType', empty: 'empty' }[reason];
    return this.i18n.t(`organization.helpManuals.upload.file.errors.${key}`);
  }

  /** Drops the chosen file and goes back to the initial state. */
  chooseAnother(): void {
    this.selectedFile.set(null);
    this.fileError.set(null);
  }

  /** Opens the preview of the chosen file with the screen's viewer. */
  previewSelected(): void {
    const file = this.selectedFile();
    if (file) this.previewRequested.emit({ file, audience: this.selectedAudience() });
  }

  /** Name and size of the chosen file, or null when there is none. */
  readonly chosenFile = computed(() => {
    const file = this.selectedFile();
    return file ? { name: file.name, size: formatFileSize(file.size) } : null;
  });

  /** Label of the choose-file button. */
  readonly chooseLabel = computed(() =>
    this.selectedFile()
      ? this.i18n.t('organization.helpManuals.upload.file.chooseAnother')
      : this.i18n.t('organization.helpManuals.upload.file.dropzone'),
  );

  /** Informative text: the system assigns the version and the current one keeps answering. */
  readonly currentKeepsWorking = computed(() =>
    this.i18n.t('organization.helpManuals.upload.info.currentKeepsWorking', {
      audience: this.audienceDisplayName(this.selectedAudience()),
    }),
  );

  /** Validates the file and emits the upload request to the screen. */
  upload(): void {
    const file = this.selectedFile();
    if (!file) return;
    const validation = validateHelpManualFile(file);
    if (!validation.ok) {
      this.fileError.set(this.rejectionText(validation.reason));
      return;
    }
    this.fileError.set(null);
    this.uploadRequested.emit({ file, audience: this.selectedAudience() });
  }
}
