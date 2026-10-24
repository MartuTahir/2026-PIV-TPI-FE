import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericFileModal,
  GenericIcon,
  GenericProgress,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  COMMUNITY_ATTACHMENT_EXTENSIONS,
  COMMUNITY_ATTACHMENT_MAX_BYTES,
  COMMUNITY_ATTACHMENT_MAX_COUNT,
  isCommunityAttachmentTypeSupported,
} from '../../data-access/community-attachments';
import { AttachmentUploadItem } from '../../data-access/community.models';

/** Shared attachment queue UI used by the post editor and the author's thread view. */
@Component({
  selector: 'app-post-attachment-upload',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericFileModal,
    GenericIcon,
    GenericProgress,
    GenericTooltip,
    TPipe,
  ],
  templateUrl: './post-attachment-upload.component.html',
  styleUrl: './post-attachment-upload.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostAttachmentUploadComponent {
  private readonly i18n = inject(I18nPort);

  /** Current selected upload queue, including per-file validation and transfer state. */
  readonly items = input<readonly AttachmentUploadItem[]>([]);

  /** Number of files already registered on the post, used to communicate the remaining capacity. */
  readonly existingCount = input(0);

  /** Locks selection and queue actions while a host screen is changing post state. */
  readonly disabled = input(false);

  /** Shows an explicit upload action in an existing thread; the editor uploads on post submit. */
  readonly showUploadAction = input(false);

  /** Shows per-file retry controls in an existing thread. */
  readonly showRetryAction = input(false);

  /** Emits the files the user confirms in the UI kit's accessible picker. */
  readonly filesSelected = output<File[]>();

  /** Emits a queue item id when the user removes that file. */
  readonly removeRequested = output<string>();

  /** Emits when the author requests upload in an existing thread. */
  readonly uploadRequested = output<void>();

  /** Emits a failed queue item's id for a retry in an existing thread. */
  readonly retryRequested = output<string>();

  readonly pickerOpen = signal(false);
  readonly pickerFiles = signal<File[]>([]);
  readonly rejectedPickerFileCount = signal(0);
  readonly acceptedExtensions = COMMUNITY_ATTACHMENT_EXTENSIONS.join(',');
  readonly maxFileSizeMb = Math.round(COMMUNITY_ATTACHMENT_MAX_BYTES / (1024 * 1024));
  readonly capacity = computed(() =>
    Math.max(
      0,
      COMMUNITY_ATTACHMENT_MAX_COUNT -
        this.existingCount() -
        this.items().filter(item => item.status !== 'invalid').length,
    ),
  );
  readonly maxSizeHint = (maxSizeMb: number): string =>
    this.i18n.t('community.attachments.maxSizeHint', { maxSizeMb });

  /** Emits the confirmed picker selection and resets modal state for the next use. */
  confirmSelection(): void {
    const files = this.pickerFiles().filter(isCommunityAttachmentTypeSupported);
    if (files.length) this.filesSelected.emit(files);
    this.pickerFiles.set([]);
    this.rejectedPickerFileCount.set(0);
    this.pickerOpen.set(false);
  }

  /** Keeps unsupported dropped or selected files out of the modal queue. */
  onPickerFilesChange(files: File[]): void {
    const acceptedFiles = files.filter(isCommunityAttachmentTypeSupported);
    this.pickerFiles.set(acceptedFiles);
    this.rejectedPickerFileCount.set(files.length - acceptedFiles.length);
  }

  /** Clears the UI kit modal queue when it is dismissed without confirmation. */
  onPickerOpenChange(open: boolean): void {
    this.pickerOpen.set(open);
    if (!open) {
      this.pickerFiles.set([]);
      this.rejectedPickerFileCount.set(0);
    }
  }

  /** Returns a translated and accessible label for the current upload phase. */
  progressLabel(item: AttachmentUploadItem): string {
    const phase =
      item.status === 'confirming'
        ? 'community.attachments.status.confirming'
        : 'community.attachments.status.uploading';
    return this.i18n.t(phase, { filename: item.file.name });
  }

  /** Returns the complete sentence exposed as aria-valuetext by GenericProgress. */
  progressValueText(item: AttachmentUploadItem): string {
    return this.i18n.t('community.attachments.status.percent', { percent: item.progress });
  }

  /** Converts the queue status into its translated textual representation. */
  statusKey(item: AttachmentUploadItem): string {
    return `community.attachments.status.${item.status}`;
  }
}
