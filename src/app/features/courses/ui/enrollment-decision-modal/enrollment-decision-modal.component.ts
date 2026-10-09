import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { GenericButton, GenericCallout, GenericModal, GenericTextarea } from '@2026-p4-fe/ui';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

/** Whether the modal resolves the pending enrollment as approved or rejected. */
export type EnrollmentDecisionMode = 'approve' | 'reject';

/**
 * Modal to approve by exception or reject a pending enrollment request.
 * The backend requires a mandatory, non-blank reason for either decision.
 */
@Component({
  selector: 'app-enrollment-decision-modal',
  standalone: true,
  imports: [OverlayFocusDirective, GenericButton, GenericCallout, GenericModal, GenericTextarea],
  template: `
    <generic-modal
      [open]="true"
      [title]="title()"
      [subtitle]="subtitle()"
      size="md"
      [dismissable]="!submitting()"
      (closed)="cancelled.emit()"
    >
      <form class="form" (submit)="submit($event)" novalidate>
        @if (requestError()) {
          <generic-callout tone="danger" title="No se pudo registrar la decisión">
            <p>{{ requestError() }}</p>
          </generic-callout>
        }

        <generic-textarea
          label="Motivo"
          placeholder="Justificación de la decisión (obligatorio)"
          [rows]="4"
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
          <generic-button
            type="submit"
            [variant]="mode() === 'approve' ? 'success' : 'danger'"
            [disabled]="submitting()"
          >
            {{ submitting() ? 'Guardando...' : confirmLabel() }}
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
export class EnrollmentDecisionModalComponent {
  /** Whether this modal approves by exception or rejects the request. */
  readonly mode = input.required<EnrollmentDecisionMode>();
  readonly submitting = input(false);
  readonly requestError = input('');
  readonly confirmed = output<string>();
  readonly cancelled = output<void>();

  readonly reason = signal('');
  readonly hasSubmitted = signal(false);

  readonly title = computed(() =>
    this.mode() === 'approve' ? 'Aprobar matrícula por excepción' : 'Rechazar matrícula',
  );

  readonly subtitle = computed(() =>
    this.mode() === 'approve'
      ? 'El alumno quedará validado y habilitado para la cursada.'
      : 'El alumno quedará con la matrícula rechazada.',
  );

  readonly confirmLabel = computed(() => (this.mode() === 'approve' ? 'Aprobar' : 'Rechazar'));

  readonly reasonError = computed(() => {
    if (!this.hasSubmitted()) return '';
    return this.reason().trim() ? '' : 'El motivo es obligatorio.';
  });

  submit(event: SubmitEvent): void {
    event.preventDefault();
    this.hasSubmitted.set(true);
    if (this.reasonError()) return;
    this.confirmed.emit(this.reason().trim());
  }
}
