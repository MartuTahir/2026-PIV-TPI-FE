import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  linkedSignal,
  output,
  resource,
} from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericDrawer,
  GenericSkeleton,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { renderHtmlPage } from '../../../courses/data-access/html-page';
import { HtmlPageFrameComponent } from '../../../courses/ui/html-page-frame/html-page-frame.component';
import { I18nPort, TPipe } from '../../../../core/i18n';
import type { NodeMaterial } from '../../data-access/roadmap/roadmap.models';
import {
  embeddedViewerOf,
  isMaterialUrlExpired,
  isSameOriginUrl,
  loadMaterialHtml,
  loadMaterialPdf,
  openableUrlOf,
  probeMaterialDisposition,
  type MaterialDisposition,
} from '../../domain/material-access';
import { materialTypeLabel } from '../labels';

/** How the published material is offered: viewer, direct download or a new tab. */
type MaterialMode = 'view' | 'download' | 'external';

/**
 * How a student reaches the material Courses holds for a content node (T-42.3). Every state is
 * written in text, never only as color: published shows title, type and its action; a draft and
 * an unavailable material say so; no material shows nothing.
 *
 * A file served from the app's own origin (the `/_s3` rewrite of the front edge) adapts to how
 * Courses signed its URL (T-33.4, CA3 of HU-46): signed `inline`, a PDF, video or image opens in a
 * viewer inside the page (`generic-drawer`); signed `attachment` (or unknown), it downloads at once.
 * The page asks the storage on its own, so the viewer turns on when Courses signs `inline` with no
 * change here. A URL on another origin (an external link) opens in a NEW TAB: it may refuse to be
 * framed. An HTML page written by the professor always opens in the viewer, as a web page in a
 * sandbox with no scripts, and is never linked as a file: on the app's origin it would run with
 * the student's session. Only absolute
 * `https://` or `http://` URLs are linked (the platform storage signs plain http over the tailnet).
 *
 * It is reusable (T-46.3 listens to `opened` to mark the reading). When the URL is expired, or
 * about to be, the action is cancelled and `renewalRequested` asks the parent for a fresh one.
 */
@Component({
  selector: 'app-material-access',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericDrawer,
    GenericSkeleton,
    GenericTooltip,
    HtmlPageFrameComponent,
    OverlayFocusDirective,
    TPipe,
  ],
  styleUrl: './material-access.component.css',
  template: `
    @if (material(); as m) {
      <section class="material" [attr.aria-label]="'materialAccess.aria' | t">
        @switch (view()) {
          @case ('published') {
            <div class="material-head">
              <generic-tooltip [text]="m.title ?? ('materialAccess.material' | t)">
                <p class="material-title">{{ m.title }}</p>
              </generic-tooltip>
              @if (m.type; as type) {
                <generic-badge tone="primary" size="sm">{{ typeLabel(type) }}</generic-badge>
              }
            </div>
            <div class="material-actions">
              @switch (mode()) {
                @case ('view') {
                  <generic-button variant="primary" size="sm" block (click)="openViewer()">
                    {{ 'materialAccess.view' | t }}
                  </generic-button>
                  @if (viewer() !== 'html') {
                    <a
                      genericButton
                      variant="secondary"
                      size="sm"
                      block
                      [href]="url()"
                      target="_blank"
                      rel="noopener noreferrer"
                      [attr.aria-label]="linkLabel()"
                      (click)="onOpen($event)"
                    >
                      {{ 'materialAccess.openInNewTab' | t }}
                    </a>
                  }
                }
                @case ('download') {
                  <a
                    genericButton
                    variant="primary"
                    size="sm"
                    block
                    [href]="url()"
                    download
                    [attr.aria-label]="downloadLabel()"
                    (click)="onOpen($event)"
                  >
                    {{ 'materialAccess.download' | t }}
                  </a>
                }
                @default {
                  <a
                    genericButton
                    variant="primary"
                    size="sm"
                    block
                    [href]="url()"
                    target="_blank"
                    rel="noopener noreferrer"
                    [attr.aria-label]="linkLabel()"
                    (click)="onOpen($event)"
                  >
                    {{ 'materialAccess.open' | t }}
                  </a>
                }
              }
            </div>
            @if (viewerOpen()) {
              <generic-drawer
                side="right"
                size="xl"
                [open]="true"
                [title]="m.title ?? ('materialAccess.material' | t)"
                [closeLabel]="'materialAccess.closeViewer' | t"
                (closed)="viewerOpen.set(false)"
              >
                @switch (viewer()) {
                  @case ('pdf') {
                    @if (frameUrl(); as frame) {
                      <iframe
                        class="viewer viewer-frame"
                        [src]="frame"
                        [title]="m.title ?? ('materialAccess.material' | t)"
                      ></iframe>
                    } @else if (pdf.error()) {
                      <p class="material-error" role="alert">
                        {{ 'materialAccess.pdfFailed' | t }}
                      </p>
                    } @else {
                      <div role="status" aria-busy="true">
                        <span class="visually-hidden">{{ 'materialAccess.pdfLoading' | t }}</span>
                        <generic-skeleton variant="card" />
                      </div>
                    }
                  }
                  @case ('video') {
                    <video class="viewer" controls preload="metadata" [src]="url()">
                      {{ 'materialAccess.videoUnsupported' | t }}
                    </video>
                  }
                  @case ('image') {
                    <img
                      class="viewer"
                      [src]="url()"
                      [alt]="m.title ?? ('materialAccess.material' | t)"
                    />
                  }
                  @case ('html') {
                    @if (htmlPage.hasValue()) {
                      <app-html-page-frame
                        [document]="htmlPage.value()"
                        [label]="m.title ?? ('materialAccess.material' | t)"
                      />
                    } @else if (htmlPage.error()) {
                      <p class="material-error" role="alert">
                        {{ 'materialAccess.htmlFailed' | t }}
                      </p>
                    } @else {
                      <div role="status" aria-busy="true">
                        <span class="visually-hidden">{{ 'materialAccess.htmlLoading' | t }}</span>
                        <generic-skeleton variant="card" />
                      </div>
                    }
                  }
                }
                @if (viewer() !== 'html') {
                  <p class="viewer-fallback">
                    <a
                      genericButton
                      variant="secondary"
                      size="sm"
                      [href]="url()"
                      target="_blank"
                      rel="noopener noreferrer"
                      [attr.aria-label]="linkLabel()"
                    >
                      {{ 'materialAccess.openInNewTab' | t }}
                    </a>
                  </p>
                }
              </generic-drawer>
            }
          }
          @case ('draft') {
            <generic-callout tone="warning" [title]="m.title ?? ('materialAccess.material' | t)">
              {{ 'materialAccess.draftBody' | t }}
            </generic-callout>
          }
          @default {
            <generic-callout tone="info" [title]="'materialAccess.material' | t">
              {{ 'materialAccess.unavailable' | t }}
            </generic-callout>
          }
        }
        @if (failed()) {
          <p class="material-error" role="alert">{{ 'materialAccess.failed' | t }}</p>
        }
      </section>
    }
  `,
})
export class MaterialAccessComponent {
  private readonly i18n = inject(I18nPort);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly document = inject(DOCUMENT);

  /** Material of the node; absent when it has none linked, and then nothing is shown. */
  readonly material = input<NodeMaterial | undefined>();
  /** Whether the last attempt to open it failed, so the message is shown. */
  readonly failed = input(false);
  /** Clock used to tell whether the URL expired; replaceable in tests. */
  readonly now = input<() => number>(() => Date.now());
  /** Asks the storage how it serves a file; replaceable in tests. */
  readonly probe = input<(url: string) => Promise<MaterialDisposition>>(url =>
    probeMaterialDisposition(url),
  );

  /** The student opened the material (viewer, download or new tab). */
  readonly opened = output<void>();
  /** The URL is expired or about to be: the parent must fetch the node detail again and open the new one. */
  readonly renewalRequested = output<void>();

  protected readonly url = computed(() => openableUrlOf(this.material()));

  private readonly sameOrigin = computed(() =>
    isSameOriginUrl(this.url(), this.document.location.origin),
  );

  /** Viewer for the file inside the page, if the browser can render it. */
  protected readonly viewer = computed(() =>
    embeddedViewerOf(this.url(), this.document.location.origin),
  );

  /** How the storage serves a file that has a viewer; only asked for those. */
  private readonly disposition = resource({
    params: () => (this.viewer() && this.viewer() !== 'html' ? this.url() : undefined),
    loader: ({ params }) => this.probe()(params),
  });

  /** Viewer only when the storage serves the file `inline`; any other own-origin file downloads. */
  protected readonly mode = computed((): MaterialMode => {
    if (!this.sameOrigin()) return 'external';
    // A page is read as text and shown sanitized, whatever disposition the URL was signed with.
    if (this.viewer() === 'html') return 'view';
    return this.viewer() && this.disposition.value() === 'inline' ? 'view' : 'download';
  });

  /**
   * Whether the in-page viewer is showing. It closes when the mode changes: a URL renewed while
   * the viewer is open may come back signed `attachment`, and then there is nothing to show.
   */
  protected readonly viewerOpen = linkedSignal({ source: this.mode, computation: () => false });

  /**
   * The PDF the viewer shows, read only while it is open. The storage may answer the iframe's own
   * request with `Content-Disposition: attachment` even when a `fetch` of the same URL gets none
   * (the probe above), and then the browser downloads it and leaves the viewer blank. So the bytes
   * are fetched here and shown from a local copy typed `application/pdf`, which the browser always
   * renders in its PDF viewer and never as a page.
   */
  protected readonly pdf = resource({
    params: () => (this.viewerOpen() && this.viewer() === 'pdf' ? this.url() : undefined),
    loader: async ({ params, abortSignal }) => {
      const bytes = await this.loadPdf()(params, abortSignal);
      return this.keepObjectUrl(
        URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })),
      );
    },
  });

  /** The HTML page the viewer shows, read only while it is open, sanitized and wrapped. */
  protected readonly htmlPage = resource({
    params: () =>
      this.viewerOpen() && this.viewer() === 'html'
        ? { url: this.url() ?? '', title: this.material()?.title ?? '' }
        : undefined,
    loader: async ({ params, abortSignal }) =>
      renderHtmlPage(await this.loadHtml()(params.url, abortSignal), params.title),
  });

  /** Reads the text of an HTML page; replaceable in tests. */
  readonly loadHtml = input<(url: string, signal: AbortSignal) => Promise<string>>((url, signal) =>
    loadMaterialHtml(url, signal),
  );

  /** Reads the bytes of the PDF; replaceable in tests. */
  readonly loadPdf = input<(url: string, signal: AbortSignal) => Promise<Blob>>((url, signal) =>
    loadMaterialPdf(url, signal),
  );

  /** The local copy of the PDF on screen, released when replaced or when the page goes away. */
  private objectUrl: string | undefined;

  /**
   * The local copy trusted for the iframe. Only built for a URL `embeddedViewerOf` accepted (an
   * http(s) URL on the app's own origin whose file is a PDF) and always typed `application/pdf`.
   */
  protected readonly frameUrl = computed((): SafeResourceUrl | undefined => {
    const local = this.pdf.hasValue() ? this.pdf.value() : undefined;
    return local && this.viewerOpen()
      ? this.sanitizer.bypassSecurityTrustResourceUrl(local)
      : undefined;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.keepObjectUrl(undefined));
  }

  /** Swaps the local copy on screen, releasing the previous one. */
  private keepObjectUrl<T extends string | undefined>(next: T): T {
    if (this.objectUrl && this.objectUrl !== next) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = next;
    return next;
  }

  /** What to show: a published material without an openable URL reads as unavailable. */
  protected readonly view = computed((): 'published' | 'draft' | 'unavailable' => {
    const status = this.material()?.status;
    if (status === 'published') return this.url() ? 'published' : 'unavailable';
    return status === 'draft' ? 'draft' : 'unavailable';
  });

  protected readonly linkLabel = computed(() => {
    this.i18n.lang();
    const title = this.material()?.title;
    const open = title
      ? this.i18n.t('materialAccess.openNamed', { title })
      : this.i18n.t('materialAccess.open');
    return `${open} ${this.i18n.t('materialAccess.newTab')}`;
  });

  protected readonly downloadLabel = computed(() => {
    this.i18n.lang();
    const title = this.material()?.title;
    return title
      ? this.i18n.t('materialAccess.downloadNamed', { title })
      : this.i18n.t('materialAccess.download');
  });

  protected typeLabel(type: string): string {
    this.i18n.lang();
    return materialTypeLabel(this.i18n, type);
  }

  /** Opens the in-page viewer, or asks for a fresh URL first when it is expired or about to be. */
  protected openViewer(): void {
    if (isMaterialUrlExpired(this.material()?.accessUrlExpiresAt, this.now()())) {
      this.renewalRequested.emit();
      return;
    }
    this.viewerOpen.set(true);
    this.opened.emit();
  }

  /** Follows the link (new tab or download), or asks for a fresh URL when it is about to expire. */
  protected onOpen(event: MouseEvent): void {
    if (isMaterialUrlExpired(this.material()?.accessUrlExpiresAt, this.now()())) {
      event.preventDefault();
      this.renewalRequested.emit();
      return;
    }
    this.opened.emit();
  }
}
