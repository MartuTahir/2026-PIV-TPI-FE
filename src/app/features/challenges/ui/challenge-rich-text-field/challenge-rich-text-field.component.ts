import { GenericButtonStyle } from '@2026-p4-fe/ui';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  buildDocument,
  DESCRIPTION_HTML_MAX_LENGTH,
  htmlToPlain,
  legacyPlainToHtml,
  normalizeDescription,
  safeChallengeUrl,
  sanitizeDescriptionHtml,
  splitDocument,
} from '../../utils/challenge-html.util';

type FormatCommand = 'bold' | 'italic' | 'code' | 'link' | 'list';

@Component({
  selector: 'app-challenge-rich-text-field',
  standalone: true,
  imports: [GenericButtonStyle, TPipe],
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
  readonly previewHtml = signal('');
  readonly descriptionMax = DESCRIPTION_HTML_MAX_LENGTH;

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nPort);
  private initialized = false;
  private ownOutput: [string, string] | null = null;
  private snapshot: { html: string; plain: string } | null = null;
  private savedLinkRange: Range | null = null;
  private inTitle = true;

  private readonly sync = effect(() => {
    const title = this.title();
    const description = this.description();
    const mode = this.mode();
    if (!this.initialized) return;
    this.updatePreview(title, description);
    if (this.ownOutput?.[0] === title && this.ownOutput[1] === description) return;
    if (mode === 'manual') {
      this.manualTitle().value = title;
      this.manualDescription().value = htmlToPlain(normalizeDescription(description));
    } else {
      this.editor().innerHTML = buildDocument(title, normalizeDescription(description));
      this.ensureStructure();
    }
    this.showCount();
  });

  ngAfterViewInit(): void {
    this.editor().innerHTML = buildDocument(this.title(), normalizeDescription(this.description()));
    this.ensureStructure();
    this.updatePreview(this.title(), this.description());
    this.initialized = true;
    this.showCount();
    this.syncToolbar();
    this.element.nativeElement
      .querySelector('#tdLbl')
      ?.addEventListener('click', () => this.focusAt(this.heading(), false));
    document.addEventListener('selectionchange', this.onSelectionChange);
    this.destroyRef.onDestroy(() =>
      document.removeEventListener('selectionchange', this.onSelectionChange),
    );
    this.element.nativeElement.addEventListener('click', event => {
      if ((event.target as Element).closest('.rt-preview-content a')) event.preventDefault();
    });
  }

  private readonly onSelectionChange = (): void => {
    if (!this.initialized || this.mode() === 'manual') return;
    const selection = window.getSelection();
    if (!selection || !this.editor().contains(selection.anchorNode)) return;
    this.inTitle =
      this.heading().contains(selection.anchorNode) || selection.anchorNode === this.heading();
    this.syncToolbar();
    this.showCount();
  };

  setMode(mode: 'rich' | 'manual'): void {
    if (mode === this.mode()) return;
    if (mode === 'manual') {
      const plain = htmlToPlain(this.description());
      this.snapshot = { html: this.description(), plain };
      this.manualTitle().value = this.title();
      this.manualDescription().value = plain;
      this.formatHidden.set(this.description() !== legacyPlainToHtml(plain));
    } else {
      const plain = this.manualDescription().value;
      const html = this.snapshot?.plain === plain ? this.snapshot.html : legacyPlainToHtml(plain);
      this.title.set(this.manualTitle().value);
      this.description.set(html);
      this.ownOutput = null;
      this.editor().innerHTML = buildDocument(this.manualTitle().value, html);
      this.snapshot = null;
      this.formatHidden.set(false);
    }
    this.mode.set(mode);
    this.showCount();
  }

  onManualInput(): void {
    this.ownOutput = [this.manualTitle().value, legacyPlainToHtml(this.manualDescription().value)];
    this.title.set(this.ownOutput[0]);
    this.description.set(this.ownOutput[1]);
    this.updatePreview(...this.ownOutput);
    this.showCount();
  }

  onEditorInput(): void {
    this.ensureStructure();
    const values = splitDocument(this.editor().innerHTML);
    if (values.title.length > 100) {
      this.heading().textContent = values.title.slice(0, 100);
      this.focusAt(this.heading(), true);
      values.title = values.title.slice(0, 100);
    }
    this.ownOutput = [values.title, values.descriptionHtml];
    this.title.set(values.title);
    this.description.set(values.descriptionHtml);
    this.updatePreview(...this.ownOutput);
    this.showCount();
    this.syncToolbar();
  }

  onBeforeInput(event: InputEvent): void {
    const inTitle = this.selectionInTitle();
    if (inTitle && event.inputType === 'insertParagraph') {
      event.preventDefault();
      this.focusAt(this.firstBody(), false);
      return;
    }
    if (
      inTitle &&
      event.inputType.startsWith('insert') &&
      event.data &&
      this.heading().textContent.length - this.selectedTextLength() + event.data.length > 100
    ) {
      event.preventDefault();
      const remaining = 100 - this.heading().textContent.length + this.selectedTextLength();
      if (remaining > 0) this.insertText(event.data.slice(0, remaining));
      this.onEditorInput();
    }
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
    if (this.selectionInTitle() && event.key === 'Enter') {
      event.preventDefault();
      this.focusAt(this.firstBody(), false);
      return;
    }
    if (!this.selectionInTitle() && event.key === 'Backspace' && this.atStartOfBody()) {
      event.preventDefault();
      this.focusAt(this.heading(), true);
      return;
    }
    if (
      !(event.ctrlKey || event.metaKey) ||
      this.disabled() ||
      this.readOnly() ||
      this.selectionInTitle()
    )
      return;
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
      this.editor().focus();
    }
  }

  onPaste(event: ClipboardEvent): void {
    event.preventDefault();
    const clipboard = event.clipboardData;
    if (!clipboard) return;
    if (this.selectionInTitle()) {
      const text = (
        clipboard.getData('text/plain') || htmlToPlain(clipboard.getData('text/html'))
      ).replace(/\s+/g, ' ');
      this.insertText(
        text.slice(
          0,
          Math.max(0, 100 - this.heading().textContent.length + this.selectedTextLength()),
        ),
      );
    } else {
      const html = clipboard.getData('text/html');
      this.insertHtml(
        html ? sanitizeDescriptionHtml(html) : legacyPlainToHtml(clipboard.getData('text/plain')),
      );
    }
    this.onEditorInput();
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
  }

  runCommand(command: FormatCommand): void {
    if (this.disabled() || this.readOnly() || this.selectionInTitle()) return;
    if (command === 'link') {
      const selection = window.getSelection();
      this.savedLinkRange = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
      this.linkBox().hidden = false;
      this.linkInput().focus();
      return;
    }
    if (command === 'code') {
      const range = window.getSelection()?.getRangeAt(0);
      if (!range) return;
      const code = document.createElement('code');
      code.textContent = range.toString() || '\u200b';
      range.deleteContents();
      range.insertNode(code);
      this.focusAt(code, true);
    } else {
      document.execCommand(command === 'list' ? 'insertUnorderedList' : command);
    }
    this.onEditorInput();
  }

  addLink(): void {
    const url = safeChallengeUrl(this.linkInput().value);
    const error = this.linkBox().querySelector<HTMLElement>('.rt-link-err')!;
    if (!url) {
      error.hidden = false;
      this.linkInput().focus();
      return;
    }
    this.linkBox().hidden = true;
    this.editor().focus();
    if (this.savedLinkRange) {
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(this.savedLinkRange);
    }
    const range = window.getSelection()?.rangeCount ? window.getSelection()!.getRangeAt(0) : null;
    if (!range || this.selectionInTitle()) return;
    const link = document.createElement('a');
    link.href = url;
    link.rel = 'noopener noreferrer';
    link.target = '_blank';
    link.textContent = range.toString() || url.replace(/^https:\/\//, '');
    range.deleteContents();
    range.insertNode(link);
    this.focusAt(link, true);
    this.onEditorInput();
  }

  onLinkKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.addLink();
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.linkBox().hidden = true;
      this.editor().focus();
    }
  }

  togglePreview(): void {
    this.previewOpen.update(value => !value);
  }
  closePreview(): void {
    this.previewOpen.set(false);
    this.element.nativeElement.querySelector<HTMLButtonElement>('.rt-preview-toggle')?.focus();
  }
  private editor(): HTMLElement {
    return this.element.nativeElement.querySelector<HTMLElement>('#rtEditor')!;
  }
  private heading(): HTMLElement {
    return this.editor().querySelector<HTMLElement>(':scope > h1')!;
  }
  private manualTitle(): HTMLInputElement {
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
  private firstBody(): HTMLElement {
    return this.editor().querySelector<HTMLElement>(':scope > :not(h1)')!;
  }

  private ensureStructure(): void {
    const editor = this.editor();
    let heading = editor.querySelector<HTMLElement>(':scope > h1');
    if (!heading) {
      heading = document.createElement('h1');
      editor.prepend(heading);
    }
    if (editor.firstElementChild !== heading) editor.prepend(heading);
    for (const extra of Array.from(editor.querySelectorAll('h1')).slice(1)) {
      const p = document.createElement('p');
      p.textContent = extra.textContent;
      extra.replaceWith(p);
    }
    if (!editor.querySelector(':scope > :not(h1)')) editor.append(document.createElement('p'));
    if (heading.textContent.length > 100) heading.textContent = heading.textContent.slice(0, 100);
    heading.dataset['ph'] = this.i18n.t('challengeCreate.richText.titlePlaceholder');
    editor.classList.toggle('title-empty', !heading.textContent);
    this.firstBody().dataset['ph'] = this.i18n.t('challengeCreate.richText.descriptionPlaceholder');
    this.firstBody().classList.toggle('body-empty', !this.firstBody().textContent?.trim());
  }

  private selectionInTitle(): boolean {
    const selection = window.getSelection();
    return (
      !!selection?.anchorNode &&
      (this.heading().contains(selection.anchorNode) || selection.anchorNode === this.heading())
    );
  }
  private selectedTextLength(): number {
    return window.getSelection()?.toString().length ?? 0;
  }
  private atStartOfBody(): boolean {
    const selection = window.getSelection();
    if (
      !selection?.rangeCount ||
      !selection.isCollapsed ||
      !this.firstBody().contains(selection.anchorNode)
    )
      return false;
    const range = document.createRange();
    range.selectNodeContents(this.firstBody());
    range.setEnd(selection.anchorNode!, selection.anchorOffset);
    return !range.toString();
  }
  private focusAt(element: HTMLElement, end: boolean): void {
    this.editor().focus();
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(!end);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    this.onSelectionChange();
  }
  private insertText(text: string): void {
    const range = window.getSelection()?.rangeCount ? window.getSelection()!.getRangeAt(0) : null;
    if (!range) return;
    range.deleteContents();
    const node = document.createTextNode(text);
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
  }
  private insertHtml(html: string): void {
    const range = window.getSelection()?.rangeCount ? window.getSelection()!.getRangeAt(0) : null;
    if (!range) return;
    const fragment = range.createContextualFragment(html);
    const last = fragment.lastChild;
    range.deleteContents();
    range.insertNode(fragment);
    if (last) {
      range.setStartAfter(last);
      range.collapse(true);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
    }
  }
  private updatePreview(title: string, description: string): void {
    this.previewHtml.set(buildDocument(title, normalizeDescription(description)));
  }
  private showCount(): void {
    const count = this.element.nativeElement.querySelector<HTMLElement>('.rt-count');
    if (!count) return;
    const inTitle =
      this.mode() === 'manual' ? document.activeElement === this.manualTitle() : this.inTitle;
    const value = inTitle ? this.title().length : normalizeDescription(this.description()).length;
    const max = inTitle ? 100 : DESCRIPTION_HTML_MAX_LENGTH;
    count.textContent = `${this.i18n.t(inTitle ? 'challengeCreate.richText.titleLabel' : 'challengeCreate.richText.descriptionLabel')} ${value}/${max}`;
    count.title = this.i18n.t('challengeCreate.richText.countTitle');
    count.classList.toggle('over', value > max);
  }
  private syncToolbar(): void {
    this.element.nativeElement
      .querySelectorAll<HTMLButtonElement>('.rt-bar [data-cmd]')
      .forEach(button => {
        button.disabled = this.inTitle || this.disabled() || this.readOnly();
        const tag = (
          { bold: 'b,strong', italic: 'i,em', code: 'code', link: 'a', list: 'li' } as Record<
            string,
            string
          >
        )[button.dataset['cmd'] ?? ''];
        const anchor = window.getSelection()?.anchorNode;
        button.setAttribute(
          'aria-pressed',
          String(
            !!tag &&
              anchor instanceof Node &&
              !!(anchor instanceof Element ? anchor : anchor.parentElement)?.closest(tag),
          ),
        );
      });
  }
}
