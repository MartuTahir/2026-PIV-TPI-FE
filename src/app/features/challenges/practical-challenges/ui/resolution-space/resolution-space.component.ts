import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

import { WorkspaceFileDto } from '../../data-access/practical-challenges.models';
import { MonacoEditorComponent } from '../monaco/monaco-editor.component';

/**
 * Resolution space of a valid practical attempt: the integrated IDE area where
 * the student works on the files of the attempt Git workspace.
 *
 * Presentational component: it exposes one editor per file in an on-demand
 * buffer seeded from the last known content and switched through file tabs.
 * Persistence of the edited content is delegated to the container page.
 */
@Component({
  selector: 'app-resolution-space',
  standalone: true,
  imports: [MonacoEditorComponent, GenericButton],
  template: `
    <section class="resolution-space">
      <header class="resolution-space__header">
        <div class="resolution-space__heading">
          <h2 class="resolution-space__title">Espacio de resolución</h2>
          <p class="resolution-space__hint">{{ statusLabel() }}</p>
        </div>

        @if (!readOnly()) {
          <generic-button
            variant="green"
            size="sm"
            [disabled]="saving() || files().length === 0"
            (click)="requestSave()"
          >
            {{ saving() ? 'Guardando…' : 'Guardar' }}
          </generic-button>
        }
      </header>

      @if (files().length > 0) {
        <div class="resolution-space__tabs" role="tablist">
          @for (file of files(); track file.path) {
            <button
              type="button"
              class="resolution-space__tab"
              [class.resolution-space__tab--active]="file.path === activePath()"
              [title]="file.path"
              (click)="selectFile(file.path)"
            >
              {{ basename(file.path) }}
            </button>
          }
        </div>

        @defer {
          <app-monaco-editor
            class="resolution-space__editor"
            [(value)]="buffer"
            [language]="language()"
            [readOnly]="readOnly()"
          />
        } @placeholder {
          <div class="resolution-space__editor-loading">Preparando el editor…</div>
        }
      } @else {
        <p class="resolution-space__empty">
          El proyecto aún no tiene archivos. Cuando el workspace se inicialice, vas a poder resolver
          el desafío acá.
        </p>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .resolution-space {
        display: grid;
        gap: 1rem;
        padding: 1rem;
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md, 0.375rem);
        background: var(--tpi-surface, #ffffff);
      }

      .resolution-space__header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        flex-wrap: wrap;
      }

      .resolution-space__heading {
        display: grid;
        gap: 0.25rem;
      }

      .resolution-space__title,
      .resolution-space__hint {
        margin: 0;
      }

      .resolution-space__title {
        font-size: 1rem;
      }

      .resolution-space__hint {
        color: var(--tpi-text-secondary, #4b5563);
        font-size: 0.875rem;
      }

      .resolution-space__tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 0.25rem;
        border-bottom: 1px solid var(--tpi-border, #e5e7eb);
      }

      .resolution-space__tab {
        padding: 0.375rem 0.75rem;
        font-size: 0.875rem;
        color: var(--tpi-text-secondary, #4b5563);
        background: transparent;
        border: 1px solid transparent;
        border-bottom: none;
        border-radius: var(--tpi-radius-sm, 0.25rem) var(--tpi-radius-sm, 0.25rem) 0 0;
        cursor: pointer;
      }

      .resolution-space__tab--active {
        color: var(--tpi-text, #111827);
        background: var(--tpi-surface-muted, #f3f4f6);
        border-color: var(--tpi-border, #e5e7eb);
      }

      .resolution-space__editor {
        display: block;
        min-height: 28rem;
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md, 0.375rem);
        overflow: hidden;
      }

      .resolution-space__editor-loading {
        display: grid;
        place-items: center;
        min-height: 28rem;
        color: var(--tpi-text-secondary, #4b5563);
        font-size: 0.875rem;
        border: 1px dashed var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md, 0.375rem);
      }

      .resolution-space__empty {
        margin: 0;
        padding: 2rem 1rem;
        color: var(--tpi-text-secondary, #4b5563);
        font-size: 0.875rem;
        border: 1px dashed var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md, 0.375rem);
        text-align: center;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResolutionSpaceComponent {
  /**
   * Files of the attempt Git workspace, projected to the editor root.
   */
  readonly files = input<WorkspaceFileDto[]>([]);

  /**
   * Whether the space is read-only (e.g. the attempt was already submitted).
   */
  readonly readOnly = input(false);

  /**
   * Whether a save is currently in flight, disabling the Guardar button.
   */
  readonly saving = input(false);

  /**
   * Emits the files with the active buffer's edits merged in when the
   * student clicks Guardar. Persistence itself is the container page's job.
   */
  readonly saveRequested = output<WorkspaceFileDto[]>();

  /**
   * Monaco language identifier of the code being edited.
   */
  readonly language = input('plaintext');

  /**
   * Path of the file whose content is currently shown in the editor.
   */
  readonly activePath = signal<string | undefined>(undefined);

  /**
   * Editable code buffer of the active file.
   */
  readonly buffer = signal('');

  /**
   * Human-readable status of the resolution space.
   */
  readonly statusLabel = computed(() => {
    if (this.readOnly()) {
      return 'Intento entregado: el espacio está en solo lectura.';
    }
    return 'Listo para resolver.';
  });

  private readonly syncFromFiles = effect(() => {
    const files = this.files();
    const active = files.find(file => file.path === this.activePath()) ?? files[0];
    this.buffer.set(active ? active.content : '');
    this.activePath.set(active ? active.path : undefined);
  });

  /**
   * Selects a file tab, seeding the buffer with its content.
   * @param path path of the file to open
   */
  selectFile(path: string): void {
    this.activePath.set(path);
  }

  /**
   * Emits the files to persist: the active file with the buffer's current
   * content, the rest as last received. Only one file is editable at a time
   * today, so a file left on another tab keeps its last saved content.
   */
  requestSave(): void {
    const active = this.activePath();
    const current = this.buffer();
    const merged = this.files().map(file =>
      file.path === active ? { path: file.path, content: current } : file,
    );
    this.saveRequested.emit(merged);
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
}
