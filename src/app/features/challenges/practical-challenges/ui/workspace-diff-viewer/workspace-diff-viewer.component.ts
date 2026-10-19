import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';

import { GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { WorkspaceFileDto } from '../../data-access/practical-challenges.models';
import { WorkspaceFileDiffKind, diffFiles } from '../../data-access/workspace-draft.store';
import { MonacoDiffEditorComponent } from '../monaco/monaco-diff-editor.component';

/**
 * Resolves the content of a file by path.
 * @param files files to look into
 * @param path path to resolve
 * @returns the content, or an empty string when the file is absent
 */
const contentOf = (files: readonly WorkspaceFileDto[], path: string | undefined): string => {
  if (!path) {
    return '';
  }
  return files.find(file => file.path === path)?.content ?? '';
};

/**
 * Presentational viewer of the differences between the saved version and the
 * local working copy. It lists only the changed files and renders a Monaco
 * diff for the selected one. It never mutates either side.
 */
@Component({
  selector: 'app-workspace-diff-viewer',
  standalone: true,
  imports: [GenericEmptyState, GenericSpinner, MonacoDiffEditorComponent, TPipe],
  template: `
    @if (changes().length === 0) {
      <generic-empty-state
        [title]="'practicalUi.diff.emptyTitle' | t"
        [description]="'practicalUi.diff.emptyDescription' | t"
      />
    } @else {
      <div class="diff-viewer__tabs" role="tablist">
        @for (change of changes(); track change.path) {
          <button
            type="button"
            class="diff-viewer__tab"
            [class.diff-viewer__tab--active]="change.path === activePath()"
            [title]="change.path"
            (click)="select(change.path)"
          >
            {{ basename(change.path) }}
            <span class="diff-viewer__kind diff-viewer__kind--{{ change.kind }}">
              {{ kindLabel(change.kind) }}
            </span>
          </button>
        }
      </div>

      @defer {
        <app-monaco-diff-editor
          class="diff-viewer__editor"
          [original]="activeOriginal()"
          [modified]="activeModified()"
          [language]="language()"
        />
      } @placeholder {
        <div class="diff-viewer__loading">
          <generic-spinner size="sm" [label]="'practicalUi.diff.loading' | t" />
        </div>
      } @loading {
        <div class="diff-viewer__loading">
          <generic-spinner size="sm" [label]="'practicalUi.diff.loading' | t" />
        </div>
      }
    }
  `,
  styles: [
    `
      :host {
        display: grid;
        gap: 0.75rem;
      }

      .diff-viewer__tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 0.25rem;
        border-bottom: 1px solid var(--tpi-border, #e5e7eb);
      }

      .diff-viewer__tab {
        display: inline-flex;
        align-items: center;
        gap: 0.375rem;
        padding: 0.375rem 0.75rem;
        font-size: 0.875rem;
        color: var(--tpi-text-secondary, #4b5563);
        background: transparent;
        border: 1px solid transparent;
        border-bottom: none;
        border-radius: var(--tpi-radius-sm) var(--tpi-radius-sm) 0 0;
        cursor: pointer;
      }

      .diff-viewer__tab--active {
        color: var(--tpi-text, #111827);
        background: var(--tpi-surface-alt);
        border-color: var(--tpi-border, #e5e7eb);
      }

      .diff-viewer__kind {
        font-size: 0.6875rem;
        text-transform: uppercase;
        letter-spacing: 0.02em;
      }

      .diff-viewer__kind--modified {
        color: var(--tpi-warning);
      }

      .diff-viewer__kind--added {
        color: var(--tpi-success);
      }

      .diff-viewer__kind--removed {
        color: var(--tpi-danger);
      }

      .diff-viewer__editor {
        display: block;
        min-height: 26rem;
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md);
        overflow: hidden;
      }

      .diff-viewer__loading {
        display: grid;
        place-items: center;
        min-height: 26rem;
        color: var(--tpi-text-secondary, #4b5563);
        font-size: 0.875rem;
        border: 1px dashed var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkspaceDiffViewerComponent {
  protected readonly i18n = inject(I18nPort);

  /**
   * Files of the saved version.
   */
  readonly original = input<readonly WorkspaceFileDto[]>([]);

  /**
   * Files of the local working copy.
   */
  readonly modified = input<readonly WorkspaceFileDto[]>([]);

  /**
   * Monaco language identifier of the compared code.
   */
  readonly language = input('plaintext');

  /**
   * Differences between both sides, ordered by path.
   */
  readonly changes = computed(() => diffFiles(this.original(), this.modified()));

  /**
   * Path of the file whose diff is currently shown.
   */
  readonly activePath = signal<string | undefined>(undefined);

  /**
   * Original content of the active file, or an empty string when it is new.
   */
  readonly activeOriginal = computed(() => contentOf(this.original(), this.activePath()));

  /**
   * Modified content of the active file, or an empty string when it was removed.
   */
  readonly activeModified = computed(() => contentOf(this.modified(), this.activePath()));

  constructor() {
    effect(() => {
      const changes = this.changes();
      const active = changes.find(change => change.path === this.activePath()) ?? changes[0];
      this.activePath.set(active?.path);
    });
  }

  /**
   * Selects the file whose diff is shown.
   * @param path path of the file to compare
   */
  select(path: string): void {
    this.activePath.set(path);
  }

  /**
   * Last path segment of a file, used as its tab label.
   * @param path editor relative path of the file
   * @returns the file name
   */
  basename(path: string): string {
    const segments = path.split('/');
    return segments[segments.length - 1] || path;
  }

  /**
   * Human-readable label of a difference kind.
   * @param kind kind of difference
   * @returns the localized label
   */
  kindLabel(kind: WorkspaceFileDiffKind): string {
    this.i18n.lang();
    return this.i18n.t(`practicalUi.diffKind.${kind}`);
  }
}
