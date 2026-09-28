import type { ElementRef } from '@angular/core';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  effect,
  input,
  signal,
  viewChild,
} from '@angular/core';

import monaco from './monaco-setup';

/**
 * Thin, Angular-native wrapper around the embedded Monaco diff editor, used to
 * show the differences between the saved version and the local working copy.
 *
 * Both sides are read-only: the comparison never edits the resolution. When
 * Monaco cannot be initialized, a fallback message is shown instead of a
 * surrogate comparison area.
 */
@Component({
  selector: 'app-monaco-diff-editor',
  standalone: true,
  template: `
    @if (editorUnavailable()) {
      <p class="monaco-diff__fallback">No se pudo cargar el comparador de cambios.</p>
    } @else {
      <div class="monaco-diff-host" #diffHost></div>
    }
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
        height: 100%;
      }

      .monaco-diff-host {
        width: 100%;
        height: 100%;
      }

      .monaco-diff__fallback {
        margin: 0;
        padding: 2rem 1rem;
        color: var(--tpi-text-secondary, #4b5563);
        font-size: 0.875rem;
        text-align: center;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MonacoDiffEditorComponent implements AfterViewInit, OnDestroy {
  /**
   * Content of the saved version, shown on the original side.
   */
  readonly original = input('');

  /**
   * Content of the local working copy, shown on the modified side.
   */
  readonly modified = input('');

  /**
   * Monaco language identifier of the compared code.
   */
  readonly language = input('plaintext');

  /**
   * Monaco theme name.
   */
  readonly theme = input('vs');

  /**
   * Whether Monaco failed to initialize, so the comparison cannot be offered.
   */
  readonly editorUnavailable = signal(false);

  private readonly diffHost = viewChild<ElementRef<HTMLDivElement>>('diffHost');
  private editor?: monaco.editor.IStandaloneDiffEditor;
  private originalModel?: monaco.editor.ITextModel;
  private modifiedModel?: monaco.editor.ITextModel;

  private readonly contentSync = effect(() => {
    const original = this.original();
    const modified = this.modified();
    if (this.originalModel && this.originalModel.getValue() !== original) {
      this.originalModel.setValue(original);
    }
    if (this.modifiedModel && this.modifiedModel.getValue() !== modified) {
      this.modifiedModel.setValue(modified);
    }
  });

  private readonly languageSync = effect(() => {
    const language = this.language();
    if (this.originalModel) {
      monaco.editor.setModelLanguage(this.originalModel, language);
    }
    if (this.modifiedModel) {
      monaco.editor.setModelLanguage(this.modifiedModel, language);
    }
  });

  ngAfterViewInit(): void {
    const host = this.diffHost()?.nativeElement;
    if (!host) {
      this.editorUnavailable.set(true);
      return;
    }
    try {
      this.originalModel = monaco.editor.createModel(this.original(), this.language());
      this.modifiedModel = monaco.editor.createModel(this.modified(), this.language());
      this.editor = monaco.editor.createDiffEditor(host, {
        readOnly: true,
        originalEditable: false,
        renderSideBySide: true,
        minimap: { enabled: false },
        automaticLayout: true,
        scrollBeyondLastLine: false,
      });
      this.editor.setModel({ original: this.originalModel, modified: this.modifiedModel });
      monaco.editor.setTheme(this.theme());
    } catch {
      this.editorUnavailable.set(true);
    }
  }

  ngOnDestroy(): void {
    this.editor?.dispose();
    this.originalModel?.dispose();
    this.modifiedModel?.dispose();
    this.editor = undefined;
    this.originalModel = undefined;
    this.modifiedModel = undefined;
  }
}
