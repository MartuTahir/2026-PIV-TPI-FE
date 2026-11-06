import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  GenericButton,
  GenericCallout,
  GenericImportButton,
  GenericInput,
  GenericModal,
  GenericProgress,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { userErrorMessage } from '../../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { ToastService } from '../../../../../core/services/toast.service';
import {
  CONTENT_FILE_ACCEPT,
  CONTENT_URL_MAX_LENGTH,
  ContentReplaceProgress,
  CourseContent,
  MAX_CONTENT_FILE_MB,
  validateContentFile,
  validateExternalUrl,
} from '../../../../courses/data-access/course-content.models';
import { CourseContentService } from '../../../../courses/data-access/course-content.service';
import { resolveExternalContent } from '../../../../courses/data-access/youtube-url';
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
    GenericButton,
    GenericCallout,
    GenericImportButton,
    GenericInput,
    GenericModal,
    GenericProgress,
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

  protected readonly file = signal<File | null>(null);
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

  /** Closes unless a replacement is running: leaving halfway would hide how it ended. */
  close(): void {
    if (this.busy()) return;
    this.closed.emit();
  }
}
