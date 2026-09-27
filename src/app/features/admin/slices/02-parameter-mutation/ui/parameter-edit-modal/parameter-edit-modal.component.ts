import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericModal, GenericTextarea } from '@2026-p4-fe/ui';

import {
  ParameterToEdit,
  REASON_MIN_LENGTH,
  UpdateParameterPayload,
} from '../../data-access/parameter-mutation.models';
import {
  formatParameterValueInput,
  parseParameterValueInput,
  validateParameterValue,
} from '../../data-access/parameter-value.validator';

/**
 * Edit form for a single global parameter (HU01 CA1/CA2/CA4, Slice 2).
 *
 * Pure presentational component: it receives the parameter to edit as an
 * `input()` and, on a valid submit, emits the payload as an `output()`. It
 * does not call the backend itself — the PUT request, the Idempotency-Key
 * header and the 403/422 handling are a separate, not-yet-built piece of
 * this slice, so this component can be tested fully in isolation.
 */
@Component({
  selector: 'app-parameter-edit-modal',
  standalone: true,
  imports: [GenericButton, GenericCallout, GenericModal, GenericTextarea],
  template: `
    <generic-modal
      [open]="true"
      title="Modificar parámetro"
      [subtitle]="parameter().key"
      tone="cyan"
      size="md"
      [dismissable]="!submitting()"
      (closed)="cancelled.emit()"
    >
      <form class="form" (submit)="submit($event)" novalidate>
        @if (requestError()) {
          <generic-callout tone="red" title="No se pudo modificar el parámetro">
            <p>{{ requestError() }}</p>
          </generic-callout>
        }

        <generic-callout tone="gold" title="Este cambio no es retroactivo">
          <p>Este cambio entra en vigencia de ahora en adelante y no recalcula históricos.</p>
        </generic-callout>

        <generic-textarea
          label="Nuevo valor (JSON)"
          placeholder='Ej: 5, "mensual" o un objeto JSON'
          [rows]="4"
          [error]="valueError()"
          [disabled]="submitting()"
          [(value)]="rawValue"
        />

        <generic-textarea
          label="Motivo del cambio"
          placeholder="Explicá por qué se modifica este parámetro"
          [rows]="3"
          [showCount]="true"
          [maxLength]="500"
          [error]="reasonError()"
          [disabled]="submitting()"
          [(value)]="reason"
        />

        <div class="actions">
          <generic-button
            type="button"
            variant="ghost"
            [disabled]="submitting()"
            (click)="cancelled.emit()"
          >
            Cancelar
          </generic-button>
          <generic-button type="submit" variant="cyan" [disabled]="submitting()">
            {{ submitting() ? 'Guardando...' : 'Guardar cambio' }}
          </generic-button>
        </div>
      </form>
    </generic-modal>
  `,
  styles: `
    .form {
      display: grid;
      gap: 1rem;
    }

    .form p {
      margin: 0;
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      padding-top: 0.5rem;
    }

    @media (max-width: 32rem) {
      .actions {
        flex-direction: column-reverse;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParameterEditModalComponent {
  /** Parameter currently shown for editing. */
  readonly parameter = input.required<ParameterToEdit>();
  /** True while the (future) PUT request is in flight. */
  readonly submitting = input(false);
  /** Error message from the last failed submit attempt, if any. */
  readonly requestError = input('');

  /** Emits the new value and reason once both pass client-side validation. */
  readonly confirmed = output<UpdateParameterPayload>();
  /** Emits when the admin cancels or dismisses the modal. */
  readonly cancelled = output<void>();

  // The form state is linked to the parameter: when the container reuses this
  // instance for another parameter, the value is preloaded again and the
  // reason and submit attempt start over instead of leaking from the last one.
  /** Raw JSON text of the new value, preloaded with the current one. */
  readonly rawValue = linkedSignal(() => formatParameterValueInput(this.parameter().value));
  /** Reason for the change. */
  readonly reason = linkedSignal({ source: this.parameter, computation: () => '' });
  /** Becomes true after the first submit attempt, so errors only show then. */
  readonly hasSubmitted = linkedSignal({ source: this.parameter, computation: () => false });

  private readonly parsedValue = computed(() => parseParameterValueInput(this.rawValue()));

  readonly valueError = computed(() => {
    if (!this.hasSubmitted()) return '';
    const parsed = this.parsedValue();
    if (parsed.error) return parsed.error;
    return validateParameterValue(this.parameter().key, parsed.value);
  });

  readonly reasonError = computed(() => {
    if (!this.hasSubmitted()) return '';
    const reason = this.reason().trim();
    if (!reason) return 'El motivo es obligatorio.';
    return reason.length >= REASON_MIN_LENGTH
      ? ''
      : `El motivo debe tener al menos ${REASON_MIN_LENGTH} caracteres.`;
  });

  submit(event: SubmitEvent): void {
    event.preventDefault();
    // Enter can submit again before the disabled button reaches the DOM.
    if (this.submitting()) return;
    this.hasSubmitted.set(true);
    if (this.valueError() || this.reasonError()) return;

    const parsed = this.parsedValue();
    this.confirmed.emit({
      value: parsed.value,
      reason: this.reason().trim(),
    });
  }
}
