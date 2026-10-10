import type { ElementRef } from '@angular/core';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  effect,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';

import { GenericEmptyState } from '@2026-p4-fe/ui';

import monaco from './monaco-setup';

/**
 * Thin, Angular-native wrapper around the embedded Monaco editor.
 *
 * Declarative inputs drive the created editor instance; edits flow back
 * through the `value` model input. The resolution space exists only through
 * this embedded IDE: when Monaco cannot be initialized, an error state is
 * shown instead of a surrogate writing area.
 */
@Component({
  selector: 'app-monaco-editor',
  standalone: true,
  imports: [GenericEmptyState],
  template: `
    @if (editorUnavailable()) {
      <generic-empty-state
        title="No se pudo cargar el editor"
        description="Refrescá la página y volvé a intentar. La resolución se habilita únicamente en el IDE embebido."
      />
    } @else {
      <div class="monaco-host" #editorHost></div>
    }
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
        height: 100%;
      }

      .monaco-host {
        width: 100%;
        height: 100%;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MonacoEditorComponent implements AfterViewInit, OnDestroy {
  /**
   * Code content, two-way bound with the parent.
   */
  readonly value = model('');

  /**
   * Monaco language identifier of the code being edited.
   */
  readonly language = input('plaintext');

  /**
   * Monaco theme name.
   */
  readonly theme = input('vs');

  /**
   * Whether the editor must be read-only.
   */
  readonly readOnly = input(false);

  /**
   * Whether Monaco failed to initialize, so the embedded IDE cannot be
   * offered. In that case an error state replaces the editor area.
   */
  readonly editorUnavailable = signal(false);

  private readonly editorHost = viewChild<ElementRef<HTMLDivElement>>('editorHost');
  private editor?: monaco.editor.IStandaloneCodeEditor;
  private readonly disposables: monaco.IDisposable[] = [];

  private readonly valueSync = effect(() => {
    const next = this.value();
    const editor = this.editor;
    if (editor && next !== editor.getValue()) {
      editor.setValue(next);
    }
  });

  private readonly languageSync = effect(() => {
    const editor = this.editor;
    const model = editor?.getModel();
    if (editor && model) {
      monaco.editor.setModelLanguage(model, this.language());
    }
  });

  private readonly themeSync = effect(() => {
    if (this.editor) {
      monaco.editor.setTheme(this.theme());
    }
  });

  private readonly readOnlySync = effect(() => {
    this.editor?.updateOptions({ readOnly: this.readOnly() });
  });

  ngAfterViewInit(): void {
    const host = this.editorHost()?.nativeElement;
    if (!host) {
      this.editorUnavailable.set(true);
      return;
    }
    try {
      this.editor = monaco.editor.create(host, {
        value: this.value(),
        language: this.language(),
        theme: this.theme(),
        readOnly: this.readOnly(),
        minimap: { enabled: false },
        automaticLayout: true,
        mouseWheelZoom: true,
        // The editor sits inside clipped, resizable panes: overflow widgets
        // (autocompletion, hover) render fixed to the viewport instead of being
        // cut by the pane bounds.
        fixedOverflowWidgets: true,
      });
      this.disposables.push(
        this.editor.onDidChangeModelContent(() => {
          const next = this.editor?.getValue() ?? '';
          if (next !== this.value()) {
            this.value.set(next);
          }
        }),
      );
    } catch {
      this.editorUnavailable.set(true);
    }
  }

  ngOnDestroy(): void {
    this.disposables.forEach(disposable => disposable.dispose());
    this.editor?.dispose();
    this.editor = undefined;
  }
}
