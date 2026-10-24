import { GenericButtonStyle, GenericTooltip } from '@2026-p4-fe/ui';
import {
  AfterViewInit,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { I18nPort, TPipe } from '../../../../core/i18n';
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

/** Tags inserted around the selection by the toolbar. */
const WRAP_TAGS: Record<'bold' | 'italic' | 'code', [string, string]> = {
  bold: ['<strong>', '</strong>'],
  italic: ['<em>', '</em>'],
  code: ['<code>', '</code>'],
};

/**
 * The challenge title (a plain input, as the backend expects it) and its description, written as
 * HTML source in a code box. The preview renders it as the challenges screens will show it. The
 * stored description is the sanitized HTML. Manual mode swaps the code box for plain text.
 */
@Component({
  selector: 'app-challenge-rich-text-field',
  standalone: true,
  imports: [GenericButtonStyle, GenericTooltip, TPipe],
  templateUrl: './challenge-rich-text-field.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'field nochg full rt-field', '[attr.aria-disabled]': 'disabled() || readOnly()' },
})
export class ChallengeRichTextFieldComponent implements AfterViewInit {
  readonly title = model('');
  readonly description = model('');
  readonly mode = model<'rich' | 'manual'>('rich');
  readonly formatHidden = model(false);
  readonly disabled = input(false);
  readonly readOnly = input(false);
  readonly titleError = input('');
  readonly descriptionError = input('');
  readonly previewOpen = signal(false);
  /** The page shown in the preview: title plus description, rendered in a sandboxed iframe. */
  readonly previewDoc = signal('');
  readonly descriptionMax = DESCRIPTION_HTML_MAX_LENGTH;

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly i18n = inject(I18nPort);
  private initialized = false;
  private ownOutput: [string, string] | null = null;
  private snapshot: { html: string; plain: string } | null = null;
  private linkSelection: { start: number; end: number } | null = null;

  private readonly sync = effect(() => {
    const title = this.title();
    const description = this.description();
    const mode = this.mode();
    if (!this.initialized) return;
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
  private readonly showPreview = afterRenderEffect(() => {
    const doc = this.previewDoc();
    if (!this.previewOpen()) return;
    const frame = this.element.nativeElement.querySelector<HTMLIFrameElement>('.rt-preview-frame');
    if (frame && frame.srcdoc !== doc) frame.srcdoc = doc;
  });

  ngAfterViewInit(): void {
    this.titleInput().value = this.title();
    this.source().value = normalizeDescription(this.description());
    this.updatePreview(this.title(), this.description());
    this.initialized = true;
    this.showCount();
    this.element.nativeElement
      .querySelector('#tdLbl')
      ?.addEventListener('click', () => this.source().focus());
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
  }

  onTitleInput(): void {
    const value = this.titleInput().value;
    this.ownOutput = [value, this.description()];
    this.title.set(value);
    this.updatePreview(value, this.description());
  }

  onManualInput(): void {
    const html = legacyPlainToHtml(this.manualDescription().value);
    this.ownOutput = [this.title(), html];
    this.description.set(html);
    this.updatePreview(this.title(), html);
    this.showCount();
  }

  /** The code box changed: the description is its sanitized HTML. */
  onEditorInput(): void {
    const html = sanitizeDescriptionHtml(this.source().value);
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
    this.element.nativeElement.querySelector<HTMLButtonElement>('.rt-preview-toggle')?.focus();
  }

  private source(): HTMLTextAreaElement {
    return this.element.nativeElement.querySelector<HTMLTextAreaElement>('#rtEditor')!;
  }
  private titleInput(): HTMLInputElement {
    return this.element.nativeElement.querySelector<HTMLInputElement>('#tm')!;
  }
  private manualDescription(): HTMLTextAreaElement {
    return this.element.nativeElement.querySelector<HTMLTextAreaElement>('#dm')!;
  }
  private linkBox(): HTMLElement {
    return this.element.nativeElement.querySelector<HTMLElement>('.rt-link')!;
  }
  private linkInput(): HTMLInputElement {
    return this.linkBox().querySelector<HTMLInputElement>('input')!;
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
