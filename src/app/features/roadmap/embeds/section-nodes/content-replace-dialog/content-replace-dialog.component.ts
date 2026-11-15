import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  resource,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import {
  GenericButton,
  GenericCallout,
  GenericDrawer,
  GenericIcon,
  GenericImportButton,
  GenericInput,
  GenericProgress,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { userErrorMessage } from '../../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { ToastService } from '../../../../../core/services/toast.service';
import { teacherNoticeOf } from '../../../../courses/data-access/course-content-indexing';
import { ContentIndexingNoticeComponent } from '../../../ui/content-indexing-notice/content-indexing-notice.component';
import {
  CONTENT_FILE_ACCEPT,
  CONTENT_URL_MAX_LENGTH,
  ContentReplaceProgress,
  CourseContent,
  MAX_CONTENT_FILE_MB,
  validateContentFile,
  validateExternalUrl,
} from '../../../../courses/data-access/course-content.models';
import {
  type ContentPreview,
  contentPreviewKindOf,
  previewOfBlob,
  videoEmbedUrlOf,
} from '../../../../courses/data-access/content-preview';
import { CourseContentService } from '../../../../courses/data-access/course-content.service';
import { resolveExternalContent } from '../../../../courses/data-access/youtube-url';
import { ContentPreviewComponent } from '../../../../courses/ui/content-preview/content-preview.component';
import { SectionResource } from '../section-resource';

/** Steps of a file replacement, in the order the progress bar shows them. */
const STAGE_STEP: Record<ContentReplaceProgress['stage'], number> = {
  preparing: 1,
  uploading: 2,
  confirming: 3,
  done: 3,
};

const STAGE_LABEL: Record<ContentReplaceProgress['stage'], string> = {
  preparing: 'courses.contentReplace.stagePreparing',
  uploading: 'courses.contentReplace.stageUploading',
  confirming: 'courses.contentReplace.stageConfirming',
  done: 'courses.contentReplace.stageConfirming',
};

/** Whether a listed resource can get a new version, and of which kind. */
export function replaceActionOf(resource: SectionResource | undefined): 'file' | 'link' | null {
  // Repositories refresh from GitHub, and written pages are edited in the node editor.
  if (!resource || resource.repository || resource.richContentFormat) return null;
  return resource.kind === 'FILE' ? 'file' : 'link';
}

/**
 * Replaces a published file, link or external video with a new version under the same content id,
 * so the reading nodes that use it and its place in the roadmap stay as they are. A file goes
 * through three steps (ask for the upload URL, upload, confirm) shown as a progress bar; until the
 * last one the students keep reading the previous version. A link or a video changes at once.
 */
@Component({
  selector: 'app-content-replace-dialog',
  standalone: true,
  imports: [
    ContentIndexingNoticeComponent,
    ContentPreviewComponent,
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericIcon,
    GenericImportButton,
    GenericInput,
    GenericProgress,
    GenericSpinner,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './content-replace-dialog.component.html',
  styleUrl: './content-replace-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContentReplaceDialogComponent {
  /** The resource to replace: a plain file, a link or an external video. */
  readonly resource = input.required<SectionResource>();
  /** The content with its new version, once it is available to students. */
  readonly replaced = output<CourseContent>();
  /** The teacher closed the dialog without replacing anything. */
  readonly closed = output<void>();

  private readonly contents = inject(CourseContentService);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly fileAccept = CONTENT_FILE_ACCEPT;
  protected readonly maxMb = MAX_CONTENT_FILE_MB;
  protected readonly urlMaxLength = CONTENT_URL_MAX_LENGTH;

  protected readonly mode = computed(() => (this.resource().kind === 'FILE' ? 'file' : 'link'));
  protected readonly isVideo = computed(() => this.resource().kind === 'VIDEO');
  /** Why the AI tutor could not use the current material, so the replacement fixes it. */
  protected readonly indexingNotice = computed(() => {
    const resource = this.resource();
    return resource.indexing?.status === 'failed'
      ? teacherNoticeOf(resource.indexing, resource)
      : null;
  });

  protected readonly file = signal<File | null>(null);
  /** A file is being dragged over the drop area. */
  protected readonly dragging = signal(false);
  /** The address being edited, starting at the current one. */
  protected readonly url = linkedSignal(() => this.resource().url ?? '');
  protected readonly urlError = signal('');
  /** Step of the file replacement in progress, or null when nothing is running. */
  protected readonly stage = signal<ContentReplaceProgress['stage'] | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  protected readonly busy = computed(() => this.saving() || this.stage() !== null);
  protected readonly step = computed(() => {
    const stage = this.stage();
    return stage ? STAGE_STEP[stage] : 0;
  });
  protected readonly stageLabel = computed(() => {
    this.i18n.lang();
    const stage = this.stage();
    return stage ? this.i18n.t(STAGE_LABEL[stage]) : '';
  });
  protected readonly urlChanged = computed(
    () => this.url().trim() !== (this.resource().url ?? '').trim(),
  );

  /**
   * What the viewer shows for a file: the version students see now until a new one is picked, then
   * the picked file, read in the browser before anything is uploaded.
   */
  protected readonly filePreview = resource({
    params: () =>
      this.mode() === 'file' ? { id: this.resource().id, file: this.file() } : undefined,
    loader: async ({ params }): Promise<ContentPreview> => {
      const blob = params.file ?? (await this.readCurrentFile(params.id));
      const kind = contentPreviewKindOf({
        type: 'FILE',
        contentType: blob.type,
        fileName: params.file?.name ?? '',
        externalUrl: null,
      });
      return this.keepObjectUrl(await previewOfBlob(kind, blob));
    },
  });

  /**
   * The player of the address being edited, as soon as it is a video YouTube or Vimeo can play. A
   * link that points at a video gets it too: many were published as links before the type existed.
   */
  protected readonly videoPreview = computed((): ContentPreview | null => {
    if (this.mode() !== 'link') return null;
    const embedUrl = videoEmbedUrlOf(this.url().trim());
    return embedUrl ? { kind: 'video', embedUrl } : null;
  });

  /** The local copy on screen (a PDF or an image), released when replaced or on close. */
  private objectUrl: string | undefined;

  constructor() {
    this.destroyRef.onDestroy(() => this.keepObjectUrl({ kind: 'none' }));
  }

  selectFile(files: File[]): void {
    const [file] = files;
    if (!file) return;
    const errorKey = validateContentFile(file);
    if (errorKey) {
      this.file.set(null);
      this.error.set(this.i18n.t(errorKey, { maxMb: this.maxMb }));
      return;
    }
    this.error.set('');
    this.file.set(file);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (!this.busy()) this.dragging.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    const area = event.currentTarget as HTMLElement | null;
    const next = event.relatedTarget as Node | null;
    // Moving over a child of the drop area is not leaving it.
    if (area && next && area.contains(next)) return;
    this.dragging.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.dragging.set(false);
    if (this.busy()) return;
    const files = event.dataTransfer?.files;
    if (files?.length) this.selectFile(Array.from(files));
  }

  replaceFile(): void {
    const file = this.file();
    if (!file || this.busy()) return;
    const resource = this.resource();
    this.error.set('');
    this.contents
      .replaceFileWithProgress(resource.id, file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: event => {
          this.stage.set(event.stage);
          if (event.stage !== 'done') return;
          this.stage.set(null);
          this.toast.success(
            this.i18n.t('courses.contentReplace.fileDone'),
            this.i18n.t('courses.contentReplace.fileDoneDetail', { name: event.content.title }),
          );
          this.replaced.emit(event.content);
        },
        error: (error: unknown) => {
          this.stage.set(null);
          this.error.set(
            userErrorMessage(error, this.i18n, this.i18n.t('courses.contentReplace.fileError')),
          );
        },
      });
  }

  saveLink(): void {
    if (this.busy()) return;
    const resource = this.resource();
    const value = this.url().trim();
    const errorKey = validateExternalUrl(value);
    if (errorKey) {
      this.urlError.set(this.i18n.t(errorKey, { maxLength: this.urlMaxLength }));
      return;
    }
    const resolution = resolveExternalContent(this.isVideo() ? 'VIDEO_EXTERNAL' : 'LINK', value);
    if (resolution.kind === 'blocked') {
      this.urlError.set(this.i18n.t('courses.content.youtube.notAVideoBody'));
      return;
    }
    // A video keeps the address the player can embed; a link keeps what the teacher wrote.
    const url = this.isVideo() ? resolution.url : value;
    this.urlError.set('');
    this.error.set('');
    this.saving.set(true);
    this.contents
      .replaceExternal(resource.id, url)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: content => {
          this.saving.set(false);
          this.toast.success(
            this.i18n.t('courses.contentReplace.linkDone'),
            this.i18n.t('courses.contentReplace.linkDoneDetail', { name: content.title }),
          );
          this.replaced.emit(content);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(
            userErrorMessage(error, this.i18n, this.i18n.t('courses.contentReplace.linkError')),
          );
        },
      });
  }

  onUrlChange(value: string): void {
    this.url.set(value);
    if (this.urlError()) this.urlError.set('');
  }

  /** Reads the version on the storage now, through a short-lived signed URL. */
  private async readCurrentFile(id: string): Promise<Blob> {
    const download = await firstValueFrom(this.contents.getDownloadUrl(id, true, { quiet: true }));
    const response = await fetch(download.url, { method: 'GET', credentials: 'omit' });
    if (!response.ok) throw new Error(`course content ${response.status}`);
    return response.blob();
  }

  private keepObjectUrl(next: ContentPreview): ContentPreview {
    const nextUrl =
      next.kind === 'pdf' ? next.objectUrl : next.kind === 'image' ? next.url : undefined;
    if (this.objectUrl && this.objectUrl !== nextUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = nextUrl;
    return next;
  }

  /** Closes unless a replacement is running: leaving halfway would hide how it ended. */
  close(): void {
    if (this.busy()) return;
    this.closed.emit();
  }
}
