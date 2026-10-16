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
 * Resolves the Monaco theme from the platform's `data-theme` attribute, the
 * same signal the CSS of the rest of the app reacts to. Unknown or absent
 * themes fall back to the light editor theme.
 * @returns the Monaco theme that matches the active app theme
 */
const readDomTheme = (): 'vs' | 'vs-dark' =>
  typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark'
    ? 'vs-dark'
    : 'vs';

/**
 * Thin, Angular-native wrapper around the embedded Monaco editor.
 *
 * Declarative inputs drive the created editor instance; edits flow back
 * through the `value` model input. The resolution space exists only through
 * this embedded IDE: when Monaco cannot be initialized, an error state is
 * shown instead of a surrogate writing area.
 *
 * The theme follows the app theme directly from `data-theme`, watched with a
 * `MutationObserver` like the surrounding CSS, so it updates instantly when the
 * theme changes without depending on Angular change detection. The editor is
 * recreated over a persistent model (keeping the content) whenever the theme
 * actually changes, because `monaco.editor.setTheme` does not always repaint
 * already-created editors.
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
   * Accepted for compatibility with existing components. The applied theme is
   * resolved from the app `data-theme` attribute, so this is not used to pick
   * the editor theme.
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

  /**
   * Re-rendered whenever `data-theme` changes, driving the theme effect.
   */
  private readonly domTheme = signal(readDomTheme());

  private readonly editorHost = viewChild<ElementRef<HTMLDivElement>>('editorHost');
  private editor?: monaco.editor.IStandaloneCodeEditor;
  private model?: monaco.editor.ITextModel;
  private observer: MutationObserver | null = null;
  private lastTheme: string | undefined;
  private readonly disposables: monaco.IDisposable[] = [];

  private readonly valueSync = effect(() => {
    const next = this.value();
    if (this.model && next !== this.model.getValue()) {
      this.model.setValue(next);
    }
  });

  private readonly languageSync = effect(() => {
    const language = this.language();
    if (this.model) {
      monaco.editor.setModelLanguage(this.model, language);
    }
  });

  private readonly themeSync = effect(() => {
    const next = this.domTheme();
    if (this.editor && next !== this.lastTheme) {
      this.applyTheme();
    }
  });

  private readonly readOnlySync = effect(() => {
    const readOnly = this.readOnly();
    this.editor?.updateOptions({ readOnly });
  });

  ngAfterViewInit(): void {
    const host = this.editorHost()?.nativeElement;
    if (!host) {
      this.editorUnavailable.set(true);
      return;
    }
    try {
      this.ensureModel();
      this.createEditor(host);
      this.lastTheme = this.domTheme();
      this.observeTheme();
    } catch {
      this.editorUnavailable.set(true);
    }
  }

  /**
   * Watches the app `data-theme` attribute directly, so the editor rebuilds
   * exactly when the theme changes, independent of Angular change detection.
   */
  private observeTheme(): void {
    if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') {
      return;
    }
    this.observer = new MutationObserver(() => this.domTheme.set(readDomTheme()));
    this.observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
  }

  /**
   * Creates the editor model once. It survives editor recreation so content,
   * language and edits are never lost when the theme changes.
   */
  private ensureModel(): void {
    if (this.model) {
      return;
    }
    this.model = monaco.editor.createModel(this.value(), this.language());
    this.disposables.push(
      this.model.onDidChangeContent(() => {
        const next = this.model?.getValue() ?? '';
        if (next !== this.value()) {
          this.value.set(next);
        }
      }),
    );
  }

  /**
   * (Re)creates the editor over the persistent model, applying the current
   * theme, read-only flag and host layout. Disposing the previous editor first
   * guarantees the new theme repaints even when Monaco does not re-color an
   * existing instance.
   * @param host the DOM node that hosts the editor
   */
  private createEditor(host: HTMLElement): void {
    const model = this.model;
    if (!model) {
      return;
    }
    this.editor?.dispose();
    this.editor = monaco.editor.create(host, {
      model,
      theme: readDomTheme(),
      readOnly: this.readOnly(),
      minimap: { enabled: false },
      automaticLayout: true,
      mouseWheelZoom: true,
      // The editor sits inside clipped, resizable panes: overflow widgets
      // (autocompletion, hover) render fixed to the viewport instead of being
      // cut by the pane bounds.
      fixedOverflowWidgets: true,
    });
  }

  /**
   * Rebuilds the editor when the app theme changed. On failure the previous
   * editor is kept so the writing area is never lost.
   */
  private applyTheme(): void {
    const host = this.editorHost()?.nativeElement;
    if (!host) {
      return;
    }
    try {
      this.createEditor(host);
      this.lastTheme = readDomTheme();
    } catch {
      // Keep the previous editor: a theme rebuild must never hide the workspace.
    }
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.editor?.dispose();
    this.model?.dispose();
    this.disposables.forEach(disposable => disposable.dispose());
    this.editor = undefined;
    this.model = undefined;
  }
}
