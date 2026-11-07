import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

/** Height of the frame before the page is measured, and its floor. */
const MIN_HEIGHT_PX = 240;

/**
 * Shows an HTML page of a section as a web page, isolated from the app. The document must come
 * from `renderHtmlPage` (sanitized and wrapped in a policy that blocks scripts); on top of that the
 * sandbox has no `allow-scripts`, so nothing in it runs. The frame grows with the page up to the
 * viewport limit; longer pages scroll inside the frame. The limit prevents viewport-relative CSS
 * from feeding back into the frame height indefinitely.
 */
@Component({
  selector: 'app-html-page-frame',
  standalone: true,
  template: `
    <iframe
      #frame
      class="frame"
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      referrerpolicy="no-referrer"
      [title]="label()"
      [srcdoc]="trusted()"
      [style.height.px]="height()"
      (load)="measure()"
    ></iframe>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .frame {
      display: block;
      width: 100%;
      max-height: 80vh;
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-control);
      background: var(--tpi-surface);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HtmlPageFrameComponent {
  private readonly sanitizer = inject(DomSanitizer);

  /** Full document from `renderHtmlPage`. */
  readonly document = input.required<string>();
  /** Accessible name of the frame: the page title. */
  readonly label = input.required<string>();

  private readonly frame = viewChild.required<ElementRef<HTMLIFrameElement>>('frame');
  protected readonly height = signal(MIN_HEIGHT_PX);
  private observer: ResizeObserver | null = null;

  /**
   * Angular would strip the styles of the page from `srcdoc`; the document is already sanitized
   * by `renderHtmlPage` and the sandbox runs no scripts, so it is passed as it is.
   */
  protected readonly trusted = computed<SafeHtml>(() =>
    this.sanitizer.bypassSecurityTrustHtml(this.document()),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.observer?.disconnect());
  }

  /** Fits the frame to the page, and again when images or fonts change its height. */
  protected measure(): void {
    const doc = this.frame().nativeElement.contentDocument;
    this.observer?.disconnect();
    if (!doc?.body) return;
    // Measure the content box, not the document viewport. Including the viewport height here
    // feeds iframe sizing back into viewport-relative CSS such as `100vh`, causing unbounded growth.
    const fit = (): void =>
      this.height.set(Math.max(MIN_HEIGHT_PX, Math.ceil(doc.body.scrollHeight)));
    fit();
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(fit);
      this.observer.observe(doc.body);
    }
  }
}
