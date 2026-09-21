import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Read-only resolution space for a practical attempt.
 *
 * This is the seam where the integrated IDE page will be inserted in a later
 * iteration. Today it only displays the statement and the last saved draft, so
 * no editing, file tree, execution or versioning is offered yet.
 */
@Component({
  selector: 'app-resolution-space-placeholder',
  template: `
    <section class="resolution-space">
      <header class="resolution-space__header">
        <h2 class="resolution-space__title">Espacio de resolución</h2>
        <p class="resolution-space__hint">
          Vista de solo lectura. El editor integrado llegará en una próxima iteración.
        </p>
      </header>

      <p class="resolution-space__statement">{{ statement() }}</p>

      @if (draftCode(); as draft) {
        <pre class="resolution-space__draft" aria-label="Borrador guardado">{{ draft }}</pre>
      } @else {
        <p class="resolution-space__empty">Todavía no hay un borrador guardado para este intento.</p>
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
        border: 1px dashed var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md, 0.375rem);
        background: var(--tpi-surface, #ffffff);
      }

      .resolution-space__title,
      .resolution-space__hint,
      .resolution-space__statement,
      .resolution-space__empty {
        margin: 0;
      }

      .resolution-space__hint,
      .resolution-space__empty {
        color: var(--tpi-text-secondary, #4b5563);
        font-size: 0.875rem;
      }

      .resolution-space__statement {
        white-space: pre-wrap;
      }

      .resolution-space__draft {
        margin: 0;
        padding: 1rem;
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md, 0.375rem);
        background: var(--tpi-bg, #fafafa);
        overflow-x: auto;
        white-space: pre-wrap;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResolutionSpacePlaceholderComponent {
  /**
   * Statement of the challenge being solved.
   */
  readonly statement = input.required<string>();

  /**
   * Last draft saved by the student for this attempt, when it exists.
   */
  readonly draftCode = input<string | null | undefined>(null);
}
