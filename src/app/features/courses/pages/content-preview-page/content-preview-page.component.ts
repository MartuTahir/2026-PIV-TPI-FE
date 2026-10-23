import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  resource,
  signal,
} from '@angular/core';

import { finalize, firstValueFrom } from 'rxjs';

import {
  GenericBackLink,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericPageLoading,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { safeReturnUrl } from '../../../../core/utils/safe-return-url';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  CONTENT_PREVIEW_LOADER,
  contentPreviewKindOf,
  VIDEO_EMBED_ORIGINS,
  videoEmbedUrlOf,
  type ContentPreview,
} from '../../data-access/content-preview';
import { CourseContent } from '../../data-access/course-content.models';
import { CourseContentService } from '../../data-access/course-content.service';
import { ContentPreviewComponent } from '../../ui/content-preview/content-preview.component';
import { contentDetails } from '../../ui/section-resource-list/section-resource-list.component';

/** Action on the file in flight, so its button is disabled while the signed URL arrives. */
type FileAction = 'open' | 'download';

/**
 * Viewer page of one course file (`/courses/:cohortId/files/:contentId`). It shows the file inside
 * the page when the browser can (PDF, image, text, CSV) and always offers to open it in a new tab
 * or download it. A YouTube or Vimeo video plays in its player, with the way to open it there. The way back is the page the user came from (`returnUrl`), or the course.
 */
@Component({
  selector: 'app-content-preview-page',
  standalone: true,
  imports: [
    ContentPreviewComponent,
    ErrorStateComponent,
    GenericBackLink,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericPageLoading,
    GenericSkeleton,
    TPipe,
  ],
  template: `
    <section class="preview-page">
      <generic-back-link [link]="backLink()" [label]="'courses.preview.back' | t" />

      @if (contentsResource.error()) {
        <app-error-state
          [title]="'courses.preview.loadErrorTitle' | t"
          [description]="'courses.preview.loadErrorBody' | t"
          [retryLabel]="'courses.preview.retry' | t"
          (retry)="contentsResource.reload()"
        />
      } @else if (content(); as file) {
        <header class="page-header">
          <div class="page-heading">
            <h1>{{ file.title }}</h1>
            <p class="page-details">{{ details() }}</p>
          </div>
          <div class="page-actions">
            @if (file.type !== 'FILE') {
              <a
                genericButton
                variant="primary"
                size="sm"
                [href]="file.externalUrl"
                target="_blank"
                rel="noopener noreferrer"
              >
                {{ 'courses.preview.openVideoSite' | t: { site: videoSite() } }}
                <span class="visually-hidden">{{ 'courses.resourceList.newTab' | t }}</span>
              </a>
            } @else {
              <generic-button
                variant="secondary"
                size="sm"
                [disabled]="pendingAction() !== null"
                (click)="openInNewTab(file)"
              >
                {{
                  (pendingAction() === 'open'
                    ? 'courses.preview.opening'
                    : 'courses.preview.openInNewTab'
                  ) | t
                }}
              </generic-button>
              <generic-button
                variant="primary"
                size="sm"
                [disabled]="pendingAction() !== null"
                (click)="download(file)"
              >
                {{
                  (pendingAction() === 'download'
                    ? 'courses.preview.downloading'
                    : 'courses.preview.download'
                  ) | t
                }}
              </generic-button>
            }
          </div>
        </header>

        @if (actionError()) {
          <generic-callout tone="danger" [title]="'courses.resources.openErrorTitle' | t">
            <p>{{ actionError() }}</p>
          </generic-callout>
        }

        @if (preview.error()) {
          <app-error-state
            [title]="'courses.preview.previewErrorTitle' | t"
            [description]="'courses.preview.previewErrorBody' | t"
            [retryLabel]="'courses.preview.retry' | t"
            (retry)="preview.reload()"
          />
        } @else if (preview.hasValue()) {
          <app-content-preview
            [preview]="preview.value()"
            [title]="file.title"
            [fileName]="file.fileName ?? ''"
          />
        } @else {
          <div class="preview-loading" role="status" aria-busy="true">
            <span class="visually-hidden">{{ 'courses.preview.loading' | t }}</span>
            <generic-skeleton variant="card" />
          </div>
        }
      } @else if (isLoadingContent()) {
        <generic-page-loading [title]="'courses.preview.loading' | t" />
      } @else {
        <app-error-state
          [title]="'courses.preview.notFoundTitle' | t"
          [description]="'courses.preview.notFoundBody' | t"
        />
      }
    </section>
  `,
  styles: `
    .preview-page {
      display: grid;
      gap: var(--space-4);
    }
    .page-header {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
      align-items: flex-end;
      justify-content: space-between;
    }
    .page-heading {
      display: grid;
      min-width: 0;
      gap: var(--space-1);
    }
    h1 {
      margin: 0;
      overflow-wrap: anywhere;
      color: var(--tpi-text);
    }
    .page-details {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
    .page-actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
      border: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContentPreviewPageComponent {
  private readonly document = inject(DOCUMENT);
  private readonly contentService = inject(CourseContentService);
  private readonly facade = inject(CohortContextFacade);
  private readonly i18n = inject(I18nPort);
  private readonly loadPreview = inject(CONTENT_PREVIEW_LOADER);

  /** Content identifier bound from the route parameter `:contentId`. */
  readonly contentId = input<string>();
  /**
   * Section that holds the file, from the query: the file is then looked up in that section's
   * list, the same one the course page showed it from.
   */
  readonly sectionId = input<string>();
  /** Page the user came from, offered as the way back when it is a local path. */
  readonly returnUrl = input<string>();

  private readonly cohortId = computed(() => this.facade.cohort()?.id);

  /**
   * Contents to look the file up in: its section's, or every content of the course the user can
   * open when the link does not say the section.
   */
  readonly contentsResource = this.contentService.listContents(
    () => this.cohortId(),
    () => this.sectionId(),
    () => !this.sectionId(),
  );

  /** The file to show once it is uploaded, or the YouTube or Vimeo video; links have no viewer. */
  readonly content = computed<CourseContent | undefined>(() => {
    if (this.contentsResource.error()) return undefined;
    return (this.contentsResource.value() ?? []).find(
      item =>
        item.id === this.contentId() &&
        item.status === 'READY' &&
        (item.type === 'FILE' || contentPreviewKindOf(item) === 'video'),
    );
  });

  /** Site of the video, named on the button that opens it there. */
  readonly videoSite = computed(() =>
    videoEmbedUrlOf(this.content()?.externalUrl)?.startsWith(VIDEO_EMBED_ORIGINS[1])
      ? 'Vimeo'
      : 'YouTube',
  );

  readonly isLoadingContent = computed(() => !this.cohortId() || this.contentsResource.isLoading());

  readonly details = computed(() => {
    this.i18n.lang();
    const content = this.content();
    if (!content) return '';
    const details = contentDetails(this.i18n, content);
    return content.fileName ? `${content.fileName} · ${details}` : details;
  });

  /** Back to where the user came from, without its query, or to the course. */
  readonly backLink = computed(() => {
    const url = safeReturnUrl(this.returnUrl() ?? null)?.split(/[?#]/)[0];
    if (url) return url;
    const cohortId = this.cohortId();
    return cohortId ? `/courses/${cohortId}/general` : '/courses';
  });

  /**
   * The content read for its viewer. A file's signed URL is asked for `inline` each time the page
   * opens: it is short-lived, so it is never kept for later. A file without viewer is not read, and
   * a video plays from its player address, with no request to the storage.
   */
  readonly preview = resource({
    params: () => {
      const content = this.content();
      return content
        ? {
            id: content.id,
            kind: contentPreviewKindOf(content),
            embedUrl: videoEmbedUrlOf(content.externalUrl),
          }
        : undefined;
    },
    loader: async ({ params, abortSignal }): Promise<ContentPreview> => {
      if (params.kind === 'none') return { kind: 'none' };
      if (params.kind === 'video' && params.embedUrl) {
        return { kind: 'video', embedUrl: params.embedUrl };
      }
      const download = await firstValueFrom(this.contentService.getDownloadUrl(params.id, true));
      return this.keepObjectUrl(await this.loadPreview(params.kind, download.url, abortSignal));
    },
  });

  readonly pendingAction = signal<FileAction | null>(null);
  readonly actionError = signal('');

  /** The local copy of the PDF on screen, released when replaced or when the page goes away. */
  private objectUrl: string | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.keepObjectUrl({ kind: 'none' }));
  }

  /**
   * Opens the file in a new tab. The tab is opened at once, inside the click, so the browser does
   * not block it, and then pointed at the signed URL when it arrives.
   */
  openInNewTab(content: CourseContent): void {
    if (this.pendingAction()) return;
    const popup = this.document.defaultView?.open('', '_blank');
    if (!popup) {
      this.actionError.set(this.i18n.t('courses.resources.popupBlocked'));
      return;
    }
    popup.opener = null;
    popup.document.title = this.i18n.t('courses.resources.opening');
    this.actionError.set('');
    this.pendingAction.set('open');
    this.contentService
      .getDownloadUrl(content.id, true)
      .pipe(finalize(() => this.pendingAction.set(null)))
      .subscribe({
        next: download => popup.location.replace(download.url),
        error: () => {
          popup.close();
          this.actionError.set(this.i18n.t('courses.resources.accessError'));
        },
      });
  }

  /** Downloads the file: the URL is signed `attachment`, so the browser saves it and stays here. */
  download(content: CourseContent): void {
    if (this.pendingAction()) return;
    this.actionError.set('');
    this.pendingAction.set('download');
    this.contentService
      .getDownloadUrl(content.id, false)
      .pipe(finalize(() => this.pendingAction.set(null)))
      .subscribe({
        next: download => this.document.defaultView?.location.assign(download.url),
        error: () => this.actionError.set(this.i18n.t('courses.resources.accessError')),
      });
  }

  /** Swaps the preview on screen, releasing the local copy of the previous PDF. */
  private keepObjectUrl(next: ContentPreview): ContentPreview {
    const nextUrl = next.kind === 'pdf' ? next.objectUrl : undefined;
    if (this.objectUrl && this.objectUrl !== nextUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = nextUrl;
    return next;
  }
}
