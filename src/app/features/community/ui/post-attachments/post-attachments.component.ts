import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import {
  GenericButtonStyle,
  GenericConfirmModal,
  GenericIcon,
  GenericIconName,
  GenericSpinner,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import {
  PostAttachment,
  getAttachmentDisplayName,
  isImageAttachment,
} from '../../data-access/community.models';
import { ImageLightboxComponent, LightboxImage } from '../image-lightbox/image-lightbox.component';

/**
 * Presentational component displaying the attachments of a post. Images (png, jpg, jpeg, gif, webp,
 * svg) are a thumbnail grid whose tiles open a larger preview in a lightbox; every other file keeps
 * the list with a type icon. Both offer download, and the uploader can delete (with confirmation).
 */
@Component({
  selector: 'app-post-attachments',
  imports: [
    GenericButtonStyle,
    GenericConfirmModal,
    GenericIcon,
    GenericSpinner,
    GenericTooltip,
    ImageLightboxComponent,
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

  /** Map of signed preview URLs for image attachments, keyed by attachment ID. */
  readonly previewUrls = input<Map<string, string>>(new Map());

  /** Ids of image attachments whose signed URL could not be obtained. */
  readonly previewFailedIds = input<ReadonlySet<string>>(new Set());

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

  /** Image attachments, shown as thumbnails. */
  readonly images = computed(() => this.attachments().filter(item => isImageAttachment(item)));

  /** Every other attachment, shown as a file list. */
  readonly files = computed(() => this.attachments().filter(item => !isImageAttachment(item)));

  /** The images in the shape the lightbox needs. */
  readonly lightboxImages = computed<LightboxImage[]>(() =>
    this.images().map(item => ({
      id: item.id,
      name: getAttachmentDisplayName(item),
      url: this.previewUrls().get(item.id),
      failed: this.previewFailedIds().has(item.id),
    })),
  );

  /** Signed URL of an attachment, once requested. */
  previewUrl(id: string): string | undefined {
    return this.previewUrls().get(id);
  }

  /** Resolves the display filename from the attachment filename property. */
  displayName(attachment: PostAttachment): string {
    return getAttachmentDisplayName(attachment);
  }

  /** Formats raw byte count into human-readable B, KB, or MB units. */
  formatFileSize(bytes: number | null | undefined): string {
    if (bytes == null || isNaN(bytes) || bytes < 0) {
      return '—';
    }
    if (bytes < 1024) {
      return `${bytes} B`;
    }
    if (bytes < 1024 * 1024) {
      const kb = (bytes / 1024).toFixed(1);
      return `${kb} KB`;
    }
    const mb = (bytes / (1024 * 1024)).toFixed(1);
    return `${mb} MB`;
  }

  /** Determines whether an attachment represents an image. */
  isImage(attachment: PostAttachment): boolean {
    return isImageAttachment(attachment);
  }

  /** Whether the thumbnail of an image cannot be shown: its URL failed or the bytes did not load. */
  isThumbnailBroken(id: string): boolean {
    return this.failedImageIds().has(id) || this.previewFailedIds().has(id);
  }

  /** Handles thumbnail image loading failure by recording the attachment ID. */
  onImageError(id: string): void {
    this.failedImageIds.update(set => {
      const next = new Set(set);
      next.add(id);
      return next;
    });
  }

  /** Resolves the appropriate GenericIconName for the attachment type. */
  iconNameFor(attachment: PostAttachment): GenericIconName {
    const type = attachment.contentType?.toLowerCase() ?? '';
    const name = this.displayName(attachment).toLowerCase();

    if (type.includes('pdf') || name.endsWith('.pdf')) {
      return 'pdf';
    }
    if (this.isImage(attachment)) {
      return 'eye';
    }
    if (
      /\.(zip|tar|gz|7z|rar)$/i.test(name) ||
      type.includes('zip') ||
      type.includes('compressed')
    ) {
      return 'folder';
    }
    return 'scroll';
  }

  /** Evaluates if the current user has permission to delete the attachment. */
  canDelete(attachment: PostAttachment): boolean {
    if (this.isReadOnly() || this.isLocked()) {
      return false;
    }
    const userId = this.currentUserId();
    return !!userId && attachment.uploadedByUserId === userId;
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
