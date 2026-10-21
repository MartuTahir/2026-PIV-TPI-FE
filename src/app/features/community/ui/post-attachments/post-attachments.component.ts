import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import {
  GenericButtonStyle,
  GenericConfirmModal,
  GenericIcon,
  GenericIconName,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import {
  PostAttachment,
  getAttachmentDisplayName,
  isImageAttachment,
} from '../../data-access/community.models';

/**
 * Presentational component displaying the list of attachments associated with a post.
 * Features type-based icons, image previews when a URL is present, download triggers,
 * and author-only delete actions backed by GenericConfirmModal.
 */
@Component({
  selector: 'app-post-attachments',
  imports: [GenericButtonStyle, GenericConfirmModal, GenericIcon, GenericTooltip, TPipe],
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

  /** Emits when the user clicks download for an attachment. */
  readonly downloadRequested = output<PostAttachment>();

  /** Emits when the user confirms deletion of an attachment. */
  readonly deleteRequested = output<PostAttachment>();

  /** Controls two-way visibility of the delete confirmation modal. */
  readonly confirmingDelete = signal(false);

  /** Holds the attachment pending deletion confirmation. */
  readonly selectedAttachmentForDelete = signal<PostAttachment | null>(null);

  /** Tracks attachment IDs whose thumbnail image failed to load, to trigger fallback to generic-icon. */
  readonly failedImageIds = signal<Set<string>>(new Set());

  /**
   * Resolves the display filename from the attachment filename property.
   */
  previewUrl(id: string): string | undefined {
    return this.previewUrls().get(id);
  }

  displayName(attachment: PostAttachment): string {
    return getAttachmentDisplayName(attachment);
  }

  /**
   * Formats raw byte count into human-readable B, KB, or MB units.
   */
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

  /**
   * Determines whether an attachment represents an image.
   */
  isImage(attachment: PostAttachment): boolean {
    return isImageAttachment(attachment);
  }

  /**
   * Checks if an attachment's preview image previously encountered a load error.
   */
  hasImageError(id: string): boolean {
    return this.failedImageIds().has(id);
  }

  /**
   * Handles thumbnail image loading failure by recording the attachment ID to switch to generic-icon fallback.
   */
  onImageError(id: string): void {
    this.failedImageIds.update(set => {
      const next = new Set(set);
      next.add(id);
      return next;
    });
  }

  /**
   * Resolves the appropriate GenericIconName for the attachment type.
   */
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

  /**
   * Evaluates if the current user has permission to delete the attachment.
   */
  canDelete(attachment: PostAttachment): boolean {
    if (this.isReadOnly() || this.isLocked()) {
      return false;
    }
    const userId = this.currentUserId();
    return !!userId && attachment.uploadedByUserId === userId;
  }

  /**
   * Triggers download emission.
   */
  onDownload(attachment: PostAttachment): void {
    this.downloadRequested.emit(attachment);
  }

  /**
   * Opens the confirmation dialog for deleting an attachment.
   */
  onAskDelete(attachment: PostAttachment): void {
    this.selectedAttachmentForDelete.set(attachment);
    this.confirmingDelete.set(true);
  }

  /**
   * Confirms deletion and emits deleteRequested with the target attachment.
   */
  onConfirmDelete(): void {
    const attachment = this.selectedAttachmentForDelete();
    if (attachment) {
      this.deleteRequested.emit(attachment);
    }
    this.confirmingDelete.set(false);
    this.selectedAttachmentForDelete.set(null);
  }

  /**
   * Cancels deletion dialog without emitting.
   */
  onCancelDelete(): void {
    this.confirmingDelete.set(false);
    this.selectedAttachmentForDelete.set(null);
  }
}
