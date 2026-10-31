import {
  GenericButton,
  GenericIcon,
  GenericInput,
  GenericPopover,
  GenericTextarea,
  GenericTooltip,
} from '@2026-p4-fe/ui';
import {
  AfterViewInit,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  model,
  signal,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { CHALLENGES_HELP_TOPICS } from '../../help-topics';
import { FieldHelpComponent } from '../field-help/field-help.component';
import {
  buildPreviewDocument,
  DESCRIPTION_HTML_MAX_LENGTH,
  htmlToPlain,
  legacyPlainToHtml,
  looksLikeHtmlSource,
  normalizeDescription,
  safeChallengeUrl,
  sanitizeDescriptionHtml,
} from '../../utils/challenge-html.util';

type FormatCommand = 'bold' | 'italic' | 'code' | 'link' | 'list';

/** Preview popover width, and the kit popover's default gap and viewport margin around it. */
const PREVIEW_WIDTH = 560;
const PREVIEW_GAP = 8;
const PREVIEW_VIEWPORT_MARGIN = 12;

/** Tags inserted around the selection by the toolbar. */
const WRAP_TAGS: Record<'bold' | 'italic' | 'code', [string, string]> = {
  bold: ['<strong>', '</strong>'],
  italic: ['<em>', '</em>'],
  code: ['<code>', '</code>'],
};

/**
 * The challenge title (GenericInput) and its description, written as HTML source in a
 * GenericTextarea code box. The preview renders it as the challenges screens will show it. The
 * stored description is the sanitized HTML. Manual mode swaps the code box for plain text via GenericTextarea.
 */
/** Nearest ancestor that scrolls, or null when only the page does. */
function scrollParent(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const overflowY = getComputedStyle(node).overflowY;
    if (overflowY === 'auto' || overflowY === 'scroll') return node;
  }
  return null;
}

@Component({
  selector: 'app-challenge-rich-text-field',
  standalone: true,
  imports: [
    FieldHelpComponent,
    HelpHintComponent,
    GenericButton,
    GenericIcon,
    GenericInput,
    GenericPopover,
    GenericTextarea,
    GenericTooltip,
    TPipe,
  ],
  templateUrl: './challenge-rich-text-field.component.html',
  styleUrl: './challenge-rich-text-field.component.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'field nochg full rt-field', '[attr.aria-disabled]': 'disabled() || readOnly()' },
})
export class ChallengeRichTextFieldComponent implements AfterViewInit {
  protected readonly help = CHALLENGES_HELP_TOPICS;
  readonly title = model('');
  readonly description = model('');
  readonly mode = model<'rich' | 'manual'>('rich');
  readonly formatHidden = model(false);
  readonly disabled = input(false);
  readonly readOnly = input(false);
  readonly titleError = input('');
  readonly titleFromNode = input(false);
  readonly descriptionError = input('');
  readonly previewOpen = signal(false);
  readonly previewWidth = PREVIEW_WIDTH;
  /**
   * Beside the eye when the panel fits to its right, else under it with no gap. The kit shifts a
   * flipped panel by the gap after keeping it in the viewport, which left it partly off screen on
   * narrow windows and at 200 % zoom; without the gap every fallback stays inside.
   */
  readonly previewPlacement = signal<'right' | 'bottom'>('right');
  readonly previewGap = computed(() => (this.previewPlacement() === 'right' ? PREVIEW_GAP : 0));
  /** The page shown in the preview: title plus description, rendered in a sandboxed iframe. */
  readonly previewDoc = signal('');
  readonly descriptionMax = DESCRIPTION_HTML_MAX_LENGTH;
  readonly normalizedDescription = computed(() => normalizeDescription(this.description()));

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);
  private initialized = false;
  private ownOutput: [string, string] | null = null;
  private snapshot: { html: string; plain: string } | null = null;
  private linkSelection: { start: number; end: number } | null = null;

  private readonly sync = effect(() => {
    const title = this.title();
    const description = this.description();
    const mode = this.mode();
    const ro = this.readOnly();
    if (!this.initialized) return;
    this.source().readOnly = ro;
    this.titleInput().readOnly = ro;
    this.manualDescription().readOnly = ro;
    this.updatePreview(title, description);
    if (this.ownOutput?.[0] === title && this.ownOutput[1] === description) return;
    this.titleInput().value = title;
    if (mode === 'manual') {
      this.manualDescription().value = htmlToPlain(normalizeDescription(description));
    } else {
      this.source().value = normalizeDescription(description);
    }
    this.showCount();
  });

  // The iframe is set through the DOM: Angular's template binding would strip the page's styles.
  // The content is already sanitized and the iframe has no permissions (sandbox with no tokens).
  // The popover floats over the page: when its button scrolls out of sight inside the form, the
  // panel would stay pinned to the edge, away from the button that opened it. Close it instead.
  private readonly closePreviewWhenButtonLeaves = effect(onCleanup => {
    if (!this.previewOpen() || typeof IntersectionObserver === 'undefined') return;
    const button = this.element.nativeElement.querySelector<HTMLElement>(
      '.rt-preview-toggle button',
    );
    if (!button) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) this.previewOpen.set(false);
      },
      { root: scrollParent(button) },
    );
    observer.observe(button);
    onCleanup(() => observer.disconnect());
  });

  // The kit's closeOnOutsideClick/closeOnFocusOut would close the preview while typing in the
  // editor, which is what it follows live. Close it when a click or the focus lands outside both
  // this field and the panel instead.
  private readonly closePreviewOnOutsideInteraction = effect(onCleanup => {
    if (!this.previewOpen()) return;
    const host = this.element.nativeElement;
    const document = host.ownerDocument;
    const onOutside = (event: Event): void => {
      const target = event.target;
      if (!(target instanceof Node) || host.contains(target)) return;
      const panel = this.previewPanel()?.nativeElement;
      if (panel && (panel.closest('.tpi-popover-panel') ?? panel).contains(target)) return;
      this.previewOpen.set(false);
    };
    document.addEventListener('pointerdown', onOutside, true);
    document.addEventListener('focusin', onOutside, true);
    onCleanup(() => {
      document.removeEventListener('pointerdown', onOutside, true);
      document.removeEventListener('focusin', onOutside, true);
    });
  });

  private readonly previewPanel = viewChild<ElementRef<HTMLElement>>('previewPanel');
  private readonly previewFrame = viewChild<ElementRef<HTMLIFrameElement>>('previewFrame');
  private readonly showPreview = afterRenderEffect(() => {
    const doc = this.previewDoc();
    if (!this.previewOpen()) return;
    const frame = this.previewFrame()?.nativeElement;
    if (frame && frame.srcdoc !== doc) frame.srcdoc = doc;
  });

  ngAfterViewInit(): void {
    this.setupElementIds();
    this.titleInput().value = this.title();
    this.source().value = normalizeDescription(this.description());
    this.updatePreview(this.title(), this.description());
    this.initialized = true;
    this.showCount();
    this.element.nativeElement
      .querySelector('#tdLbl')
      ?.addEventListener('click', () => this.source().focus());
    this.placePreview();
    const view = this.element.nativeElement.ownerDocument.defaultView;
    const onResize = (): void => this.placePreview();
    view?.addEventListener('resize', onResize);
    this.destroyRef.onDestroy(() => view?.removeEventListener('resize', onResize));
  }

  setMode(mode: 'rich' | 'manual'): void {
    if (mode === this.mode()) return;
    if (mode === 'manual') {
      const plain = htmlToPlain(this.description());
      this.snapshot = { html: this.description(), plain };
      this.manualDescription().value = plain;
      this.formatHidden.set(this.description() !== legacyPlainToHtml(plain));
    } else {
      const plain = this.manualDescription().value;
      const html = this.snapshot?.plain === plain ? this.snapshot.html : legacyPlainToHtml(plain);
      this.description.set(html);
      this.ownOutput = null;
      this.source().value = normalizeDescription(html);
      this.snapshot = null;
      this.formatHidden.set(false);
    }
    this.mode.set(mode);
    this.showCount();
    this.setupElementIds();
  }

  onTitleInput(val?: string): void {
    const value = val ?? this.titleInput().value;
    this.ownOutput = [value, this.description()];
    this.title.set(value);
    this.updatePreview(value, this.description());
  }

  onManualInput(val?: string): void {
    const raw = val ?? this.manualDescription().value;
    const html = legacyPlainToHtml(raw);
    this.ownOutput = [this.title(), html];
    this.description.set(html);
    this.updatePreview(this.title(), html);
    this.showCount();
  }

  /** The code box changed: the description is its sanitized HTML. */
  onEditorInput(val?: string): void {
    const raw = val ?? this.source().value;
    const html = sanitizeDescriptionHtml(raw);
    const description = htmlToPlain(html) ? html : '';
    this.ownOutput = [this.title(), description];
    this.description.set(description);
    this.updatePreview(this.title(), description);
    this.showCount();
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.previewOpen()) {
      event.preventDefault();
      this.closePreview();
      return;
    }
    if (event.altKey && event.key === 'F10') {
      event.preventDefault();
      this.element.nativeElement
        .querySelector<HTMLButtonElement>('.rt-bar button:not(:disabled)')
        ?.focus();
      return;
    }
    if (!(event.ctrlKey || event.metaKey) || this.disabled() || this.readOnly()) return;
    const key = event.key.toLowerCase();
    const command: FormatCommand | undefined =
      key === 'b'
        ? 'bold'
        : key === 'i'
          ? 'italic'
          : key === 'e'
            ? 'code'
            : key === 'k'
              ? 'link'
              : event.shiftKey && (key === '8' || key === '*')
                ? 'list'
                : undefined;
    if (command) {
      event.preventDefault();
      this.runCommand(command);
    }
  }

  onToolbarKeydown(event: KeyboardEvent): void {
    const toolbar = event.currentTarget as HTMLElement;
    const buttons = Array.from(
      toolbar.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
    );
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if ((event.key === 'ArrowRight' || event.key === 'ArrowLeft') && buttons.length) {
      event.preventDefault();
      buttons[
        (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length
      ]?.focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.source().focus();
    }
  }

  /**
   * Content copied from a rendered page arrives as formatted HTML: it is pasted as HTML source, so
   * the box keeps the formatting. Text that already is HTML source, or plain text, pastes as is.
   */
  onPaste(event: ClipboardEvent): void {
    const clipboard = event.clipboardData;
    if (!clipboard || this.disabled() || this.readOnly()) return;
    const html = clipboard.getData('text/html');
    const plain = clipboard.getData('text/plain');
    if (!html.trim() || looksLikeHtmlSource(plain)) return;
    const formatted = sanitizeDescriptionHtml(html);
    if (!formatted) return;
    event.preventDefault();
    this.insertText(formatted);
  }

  runCommand(command: FormatCommand): void {
    if (this.disabled() || this.readOnly()) return;
    const box = this.source();
    const start = box.selectionStart;
    const end = box.selectionEnd;
    if (command === 'link') {
      this.linkSelection = { start, end };
      this.linkBox().hidden = false;
      this.linkInput().focus();
      return;
    }
    if (command === 'list') {
      const lines = box.value
        .slice(start, end)
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean);
      const items = (lines.length ? lines : ['']).map(line => `<li>${line}</li>`).join('\n');
      this.replaceSelection(`<ul>\n${items}\n</ul>`, start, end);
      return;
    }
    const [open, close] = WRAP_TAGS[command];
    this.wrapSelection(open, close, start, end);
  }

  addLink(): void {
    const url = safeChallengeUrl(this.linkInput().value);
    const error = this.linkBox().querySelector<HTMLElement>('.rt-link-err')!;
    if (!url) {
      error.hidden = false;
      this.linkInput().focus();
      return;
    }
    error.hidden = true;
    this.linkBox().hidden = true;
    const box = this.source();
    const { start, end } = this.linkSelection ?? {
      start: box.selectionStart,
      end: box.selectionEnd,
    };
    const label = box.value.slice(start, end) || url.replace(/^https:\/\//, '');
    this.replaceSelection(`<a href="${url}">${label}</a>`, start, end);
    this.linkSelection = null;
  }

  onLinkKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.addLink();
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.linkBox().hidden = true;
      this.source().focus();
    }
  }

  togglePreview(): void {
    this.previewOpen.update(value => !value);
  }
  closePreview(): void {
    this.previewOpen.set(false);
    this.element.nativeElement
      .querySelector<HTMLButtonElement>('.rt-preview-toggle > button')
      ?.focus();
  }

  /** Chooses the preview side from the room beside the eye; also run right before it opens. */
  placePreview(): void {
    const eye = this.element.nativeElement.querySelector<HTMLElement>('.rt-preview-toggle button');
    if (!eye) return;
    const room = eye.ownerDocument.documentElement.clientWidth - eye.getBoundingClientRect().right;
    const fitsRight = room >= PREVIEW_GAP + PREVIEW_WIDTH + PREVIEW_VIEWPORT_MARGIN;
    this.previewPlacement.set(fitsRight ? 'right' : 'bottom');
  }

  private setupElementIds(): void {
    const titleInput = this.element.nativeElement.querySelector<HTMLInputElement>(
      '.rt-title generic-input input, .rt-title input',
    );
    if (titleInput) {
      titleInput.id = 'tm';
      titleInput.setAttribute('name', 'title');
      titleInput.addEventListener('input', () => this.onTitleInput(titleInput.value));
    }
    const titleLabel = this.element.nativeElement.querySelector<HTMLLabelElement>(
      '.rt-title generic-input label, .rt-title label',
    );
    if (titleLabel) {
      titleLabel.classList.add('lbl');
      titleLabel.setAttribute('for', 'tm');
      titleLabel.innerHTML = `${this.i18n.t('challengeCreate.richText.titleLabel')} <span class="req">*</span>`;
    }

    const sourceArea = this.element.nativeElement.querySelector<HTMLTextAreaElement>(
      '.rt-doc generic-textarea textarea, .rt-doc textarea',
    );
    if (sourceArea) {
      sourceArea.id = 'rtEditor';
      sourceArea.setAttribute('name', 'description');
      sourceArea.addEventListener('input', () => this.onEditorInput(sourceArea.value));
      sourceArea.addEventListener('paste', (e: ClipboardEvent) => this.onPaste(e));
    }

    const manualArea = this.element.nativeElement.querySelector<HTMLTextAreaElement>(
      '.rt-manual generic-textarea textarea, .rt-manual textarea',
    );
    if (manualArea) {
      manualArea.id = 'dm';
      manualArea.setAttribute('name', 'description');
      manualArea.addEventListener('input', () => this.onManualInput(manualArea.value));
      manualArea.addEventListener('focus', () => this.onManualInput(manualArea.value));
    }
    const manualLabel = this.element.nativeElement.querySelector<HTMLLabelElement>(
      '.rt-manual generic-textarea label, .rt-manual label',
    );
    if (manualLabel) {
      manualLabel.classList.add('lbl');
      manualLabel.setAttribute('for', 'dm');
      manualLabel.innerHTML = `${this.i18n.t('challengeCreate.richText.descriptionLabel')} <span class="opt">${this.i18n.t('challengeCreate.richText.optional')}</span>`;
    }
  }

  private source(): HTMLTextAreaElement {
    return (
      this.element.nativeElement.querySelector<HTMLTextAreaElement>('#rtEditor') ??
      this.element.nativeElement.querySelector<HTMLTextAreaElement>('.rt-doc textarea')!
    );
  }
  private titleInput(): HTMLInputElement {
    return (
      this.element.nativeElement.querySelector<HTMLInputElement>('#tm') ??
      this.element.nativeElement.querySelector<HTMLInputElement>('.rt-title input')!
    );
  }
  private manualDescription(): HTMLTextAreaElement {
    return (
      this.element.nativeElement.querySelector<HTMLTextAreaElement>('#dm') ??
      this.element.nativeElement.querySelector<HTMLTextAreaElement>('.rt-manual textarea')!
    );
  }
  private linkBox(): HTMLElement {
    return this.element.nativeElement.querySelector<HTMLElement>('.rt-link')!;
  }
  private linkInput(): HTMLInputElement {
    return (
      this.linkBox().querySelector<HTMLInputElement>('generic-input input') ??
      this.linkBox().querySelector<HTMLInputElement>('input')!
    );
  }

  /** Wraps the selection in a tag; with nothing selected, leaves the caret between the tags. */
  private wrapSelection(open: string, close: string, start: number, end: number): void {
    const selected = this.source().value.slice(start, end);
    this.replaceSelection(
      `${open}${selected}${close}`,
      start,
      end,
      selected ? undefined : open.length,
    );
  }

  /** Replaces a range of the code box; the caret goes after the text, or `caret` characters in. */
  private replaceSelection(text: string, start: number, end: number, caret?: number): void {
    const box = this.source();
    box.focus();
    box.setRangeText(text, start, end, 'end');
    if (caret !== undefined) box.setSelectionRange(start + caret, start + caret);
    this.onEditorInput();
  }

  private insertText(text: string): void {
    const box = this.source();
    this.replaceSelection(text, box.selectionStart, box.selectionEnd);
  }

  private updatePreview(title: string, description: string): void {
    this.previewDoc.set(buildPreviewDocument(title, normalizeDescription(description)));
  }

  private showCount(): void {
    const count = this.element.nativeElement.querySelector<HTMLElement>('.rt-count');
    if (!count) return;
    const value = normalizeDescription(this.description()).length;
    count.textContent = `${this.i18n.t('challengeCreate.richText.descriptionLabel')} ${value}/${DESCRIPTION_HTML_MAX_LENGTH}`;
    count.title = this.i18n.t('challengeCreate.richText.countTitle');
    count.classList.toggle('over', value > DESCRIPTION_HTML_MAX_LENGTH);
  }
}
