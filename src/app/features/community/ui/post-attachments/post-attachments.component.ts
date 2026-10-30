import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import {
  GenericButtonStyle,
  GenericConfirmModal,
  GenericIcon,
  GenericIconName,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import {
  AttachmentPreviewKind,
  attachmentIcon,
  attachmentPreviewKind,
  formatFileSize,
  safePreviewUrl,
} from '../../data-access/attachment-preview';
import { PostAttachment, getAttachmentDisplayName } from '../../data-access/community.models';
import { AttachmentTextPreviewComponent } from '../attachment-text-preview/attachment-text-preview.component';
import { ImageLightboxComponent, LightboxImage } from '../image-lightbox/image-lightbox.component';
import { PdfViewerModalComponent } from '../pdf-viewer-modal/pdf-viewer-modal.component';

/**
 * Presentational component displaying the attachments of a post, from the preview URL each one
 * carries. Images (png, jpg) are shown complete and open the lightbox; text files (java, sql, json,
 * txt) are shown complete in a code block with «Copiar»; every other file, or one without a safe
 * preview URL, keeps the list with a type icon. All offer download, and the uploader can delete
 * (with confirmation). The kind comes from the extension, never from the content type.
 */
@Component({
  selector: 'app-post-attachments',
  imports: [
    AttachmentTextPreviewComponent,
    GenericButtonStyle,
    GenericConfirmModal,
    GenericIcon,
    GenericTooltip,
    ImageLightboxComponent,
    PdfViewerModalComponent,
    TPipe,
  ],
  templateUrl: './post-attachments.component.html',
  styleUrl: './post-attachments.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostAttachmentsComponent {
  /** Attachments linked to the post. */
  readonly attachments = input<PostAttachment[]>([]);

  /** Currently authenticated user id, used to determine author deletion permissions. */
  readonly currentUserId = input<string | null>(null);

  /** Whether the community is archived in read-only mode. */
  readonly isReadOnly = input<boolean>(false);

  /** Whether the post is locked. */
  readonly isLocked = input<boolean>(false);

  /** Emits when the user clicks download for an attachment. */
  readonly downloadRequested = output<PostAttachment>();

  /** Emits when the user confirms deletion of an attachment. */
  readonly deleteRequested = output<PostAttachment>();

  /** Controls two-way visibility of the delete confirmation modal. */
  readonly confirmingDelete = signal(false);

  /** Holds the attachment pending deletion confirmation. */
  readonly selectedAttachmentForDelete = signal<PostAttachment | null>(null);

  /** Tracks attachment IDs whose thumbnail image failed to load, to trigger the fallback. */
  readonly failedImageIds = signal<Set<string>>(new Set());

  /** Whether the larger preview is on screen. */
  readonly previewOpen = signal(false);

  /** Position, among the images, of the one the larger preview shows. */
  readonly previewIndex = signal(0);
  readonly pdfModalOpen = signal(false);
  readonly selectedPdf = signal<PostAttachment | null>(null);

  /** Image attachments with a safe preview URL, shown complete. */
  readonly images = computed(() => this.attachments().filter(item => this.shownAs(item, 'image')));

  /** Text attachments with a safe preview URL, shown in a code block. */
  readonly texts = computed(() => this.attachments().filter(item => this.shownAs(item, 'text')));

  /** Every other attachment, shown as a file list. */
  readonly files = computed(() =>
    this.attachments().filter(item => !this.shownAs(item, 'image') && !this.shownAs(item, 'text')),
  );

  /** The images in the shape the lightbox needs. */
  readonly lightboxImages = computed<LightboxImage[]>(() =>
    this.images().map(item => ({
      id: item.id,
      name: getAttachmentDisplayName(item),
      url: this.previewUrl(item) ?? undefined,
      failed: false,
    })),
  );

  /** Preview URL of an attachment, only when it is an absolute http(s) URL. */
  previewUrl(attachment: PostAttachment): string | null {
    return safePreviewUrl(attachment.previewUrl);
  }

  /** Resolves the display filename from the attachment filename property. */
  displayName(attachment: PostAttachment): string {
    return getAttachmentDisplayName(attachment);
  }

  /** Formats raw byte count into human-readable B, KB, or MB units. */
  formatFileSize(bytes: number | null | undefined): string {
    return formatFileSize(bytes);
  }

  /** Whether the bytes of an image did not load (an expired URL). */
  isThumbnailBroken(id: string): boolean {
    return this.failedImageIds().has(id);
  }

  /** Handles thumbnail image loading failure by recording the attachment ID. */
  onImageError(id: string): void {
    this.failedImageIds.update(set => {
      const next = new Set(set);
      next.add(id);
      return next;
    });
  }

  /** Resolves the kit icon of the attachment, by its extension. */
  iconNameFor(attachment: PostAttachment): GenericIconName {
    return attachmentIcon(this.displayName(attachment));
  }

  /** Whether an attachment is previewed as the given kind: right extension and a safe URL. */
  private shownAs(attachment: PostAttachment, kind: AttachmentPreviewKind): boolean {
    return (
      attachmentPreviewKind(this.displayName(attachment)) === kind && !!this.previewUrl(attachment)
    );
  }

  /** Evaluates if the current user has permission to delete the attachment. */
  canDelete(attachment: PostAttachment): boolean {
    if (this.isReadOnly() || this.isLocked()) {
      return false;
    }
    const userId = this.currentUserId();
    return !!userId && attachment.uploadedByUserId === userId;
  }

  /** Evaluates whether an attachment is a PDF with a valid signed preview URL. */
  isPdf(attachment: PostAttachment): boolean {
    return this.shownAs(attachment, 'pdf');
  }

  /** Opens the PDF viewer modal for the given PDF attachment. */
  openPdfPreview(attachment: PostAttachment): void {
    this.selectedPdf.set(attachment);
    this.pdfModalOpen.set(true);
  }

  /** Triggers download from within the PDF viewer modal. */
  onPdfModalDownload(): void {
    const pdf = this.selectedPdf();
    if (pdf) {
      this.onDownload(pdf);
    }
  }

  /** Opens the larger preview on the given image. */
  openPreview(attachment: PostAttachment): void {
    const position = this.images().findIndex(item => item.id === attachment.id);
    this.previewIndex.set(Math.max(0, position));
    this.previewOpen.set(true);
  }

  /** Download requested from the larger preview, by attachment id. */
  onPreviewDownload(id: string): void {
    const attachment = this.attachments().find(item => item.id === id);
    if (attachment) {
      this.onDownload(attachment);
    }
  }

  /** Triggers download emission. */
  onDownload(attachment: PostAttachment): void {
    this.downloadRequested.emit(attachment);
  }

  /** Opens the confirmation dialog for deleting an attachment. */
  onAskDelete(attachment: PostAttachment): void {
    this.selectedAttachmentForDelete.set(attachment);
    this.confirmingDelete.set(true);
  }

  /** Confirms deletion and emits deleteRequested with the target attachment. */
  onConfirmDelete(): void {
    const attachment = this.selectedAttachmentForDelete();
    if (attachment) {
      this.deleteRequested.emit(attachment);
    }
    this.confirmingDelete.set(false);
    this.selectedAttachmentForDelete.set(null);
  }

  /** Cancels deletion dialog without emitting. */
  onCancelDelete(): void {
    this.confirmingDelete.set(false);
    this.selectedAttachmentForDelete.set(null);
  }
}
