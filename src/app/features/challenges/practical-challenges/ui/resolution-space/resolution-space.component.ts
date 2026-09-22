import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { MonacoEditorComponent } from '../monaco/monaco-editor.component';

/**
 * Resolution space of a valid practical attempt: the integrated IDE area where
 * the student works on the solution draft.
 *
 * Presentational component: it exposes an editable buffer seeded from the last
 * saved draft and emits a `saveRequest` on every explicit "save draft" action.
 * Persistence is delegated to the container page.
 */
@Component({
  selector: 'app-resolution-space',
  standalone: true,
  imports: [MonacoEditorComponent],
  template: `
    <section class="resolution-space">
      <header class="resolution-space__header">
        <div class="resolution-space__heading">
          <h2 class="resolution-space__title">Espacio de resolución</h2>
          <p class="resolution-space__hint">{{ statusLabel() }}</p>
        </div>
        <!-- DRAFT OFF: backend dropped draft. Restore on Git integration.
        @if (!readOnly()) {
          <generic-button
            variant="cyan"
            size="sm"
            [disabled]="!dirty() || saving()"
            (click)="save()"
          >
            Guardar borrador
          </generic-button>
        }
        -->
      </header>

      <!-- DRAFT OFF: backend dropped draft. Restore on Git integration.
      @if (saveError(); as error) {
        <generic-callout tone="red" title="No se pudo guardar el borrador">
          <p>{{ error }}</p>
        </generic-callout>
      }
      -->

      @defer {
        <app-monaco-editor
          class="resolution-space__editor"
          [(value)]="draft"
          [language]="language()"
          [readOnly]="readOnly()"
        />
      } @placeholder {
        <div class="resolution-space__editor-loading">Preparando el editor…</div>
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
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResolutionSpaceComponent {
  /**
   * Whether the space is read-only (e.g. the attempt was already submitted).
   */
  readonly readOnly = input(false);

  /**
   * Monaco language identifier of the code being edited.
   */
  readonly language = input('plaintext');

  /**
   * Editable code buffer of the resolution space.
   */
  readonly draft = signal('');

  /**
   * Human-readable status of the resolution space.
   */
  readonly statusLabel = computed(() => {
    if (this.readOnly()) {
      return 'Intento entregado: el espacio está en solo lectura.';
    }
    return 'Listo para resolver.';
  });

  // DRAFT OFF: backend dropped draft. Restore on Git integration.
  //
  // /**
  //  * Last draft persisted for the attempt, when it exists.
  //  */
  // readonly draftCode = input<string | null | undefined>(null);
  //
  // /**
  //  * Whether a draft save is currently in flight.
  //  */
  // readonly saving = input(false);
  //
  // /**
  //  * Message of the last failed save, when it happened.
  //  */
  // readonly saveError = input<string | null | undefined>(null);
  //
  // /**
  //  * Emitted with the current content when the student requests saving the
  //  * draft.
  //  */
  // readonly saveRequest = output<string>();
  //
  // /**
  //  * Whether the buffer differs from the last persisted draft.
  //  */
  // readonly dirty = computed(() => this.draft() !== (this.draftCode() ?? ''));
  //
  // private readonly syncFromSaved = effect(() => {
  //   if (this.saving()) {
  //     return;
  //   }
  //   this.draft.set(this.draftCode() ?? '');
  // });
  //
  // /**
  //  * Requests persisting the current buffer content.
  //  */
  // save(): void {
  //   if (this.readOnly() || this.saving() || !this.dirty()) {
  //     return;
  //   }
  //   this.saveRequest.emit(this.draft());
  // }
  //
  // @HostListener('window:keydown', ['$event'])
  // protected onKeydown(event: KeyboardEvent): void {
  //   if (event.ctrlKey && (event.key === 's' || event.key === 'S')) {
  //     event.preventDefault();
  //     this.save();
  //   }
  // }
}
