import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton, GenericCallout, GenericModal } from '@2026-p4-fe/ui';

import { LlmModel } from '../../data-access/llm-model.models';
import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';

/**
 * Confirmation modal shown before switching the active model of a function.
 * It displays the current active model and the new one and requires an
 * explicit confirmation before the switch is executed (CA4). Stays a
 * `GenericModal` (not a drawer): it's a blocking confirmation, the only
 * allowed exception in the `overlays-and-disclosure` skill.
 */
@Component({
  selector: 'app-llm-model-switch-modal',
  standalone: true,
  imports: [OverlayFocusDirective, GenericButton, GenericCallout, GenericModal],
  template: `
    <generic-modal
      [open]="true"
      title="Activar modelo"
      subtitle="La conmutación reemplaza el modelo activo de esta función."
      size="md"
      [dismissable]="!submitting()"
      (closed)="cancelled.emit()"
    >
      @if (requestError()) {
        <generic-callout tone="red" title="No se pudo conmutar el modelo">
          <p>{{ requestError() }}</p>
        </generic-callout>
      }

      <div class="switch-summary">
        <div class="model-box">
          <span class="model-role">Modelo actual</span>
          @if (currentModel(); as current) {
            <span class="model-name">
              {{ current.provider }} · {{ current.modelName }} {{ current.modelVersion }}
            </span>
          } @else {
            <span class="model-name">Sin modelo activo</span>
          }
        </div>
        <span class="switch-arrow" aria-hidden="true">→</span>
        <div class="model-box model-box--new">
          <span class="model-role">Nuevo modelo</span>
          <span class="model-name">
            {{ targetModel().provider }} · {{ targetModel().modelName }}
            {{ targetModel().modelVersion }}
          </span>
        </div>
      </div>

      <p class="impact-note">
        El modelo activo actual pasará a reserva y las próximas evaluaciones usarán el nuevo modelo.
      </p>

      <div class="actions">
        <generic-button
          type="button"
          variant="ghost"
          [disabled]="submitting()"
          (click)="cancelled.emit()"
        >
          Cancelar
        </generic-button>
        <generic-button
          type="button"
          variant="gold"
          [disabled]="submitting()"
          (click)="confirmed.emit()"
        >
          {{ submitting() ? 'Activando...' : 'Activar y conmutar' }}
        </generic-button>
      </div>
    </generic-modal>
  `,
  styles: `
    .switch-summary {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 1rem;
    }

    .model-box {
      display: grid;
      gap: 0.25rem;
      padding: 0.75rem;
      border: 1px solid var(--tpi-border);
      border-radius: 0.5rem;
    }

    .model-box--new {
      border-color: var(--tpi-primary);
    }

    .model-role {
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--tpi-text-secondary);
    }

    .model-name {
      font-weight: 600;
    }

    .switch-arrow {
      font-size: 1.25rem;
    }

    .impact-note {
      margin: 1rem 0 0;
      color: var(--tpi-text-secondary);
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      padding-top: 0.5rem;
    }

    @media (max-width: 32rem) {
      .switch-summary {
        grid-template-columns: 1fr;
      }

      .switch-arrow {
        transform: rotate(90deg);
        justify-self: center;
      }

      .actions {
        flex-direction: column-reverse;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmModelSwitchModalComponent {
  /** Model to activate. */
  readonly targetModel = input.required<LlmModel>();

  /** Currently active model of the same function, if any. */
  readonly currentModel = input<LlmModel | null>(null);

  /** Whether the switch request is being processed. */
  readonly submitting = input(false);

  /** Last operation error, shown as a callout inside the modal. */
  readonly requestError = input('');

  /** Emitted when the user explicitly confirms the switch. */
  readonly confirmed = output<void>();

  /** Emitted when the user cancels or dismisses the modal. */
  readonly cancelled = output<void>();
}
