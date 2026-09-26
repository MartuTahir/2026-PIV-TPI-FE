import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import { GenericBadge, GenericButton, GenericCallout } from '@2026-p4-fe/ui';

import { NotificationTrigger, TriggerStatus } from '../../data-access/notification-trigger.models';

const NON_WHITESPACE_REGEX = /.*\S.*/;

interface StatusForm {
  modificationReason: FormControl<string>;
}

/**
 * Accessible confirmation dialog for activating or deactivating a notification trigger.
 * Enforces mandatory audit modification reasons and prevents deactivation of systemRequired triggers.
 */
@Component({
  selector: 'app-trigger-status-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, GenericButton, GenericBadge, GenericCallout],
  template: `
    <div class="modal-backdrop" (click)="onCancel()" (keydown.escape)="onCancel()"></div>
    <div
      class="modal-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-dialog-title"
    >
      <header class="modal-header">
        <h2 id="status-dialog-title" class="modal-title">
          {{ isDeactivating() ? 'Pausar Disparador' : 'Activar Disparador' }}
        </h2>
        <button
          type="button"
          class="close-button"
          (click)="onCancel()"
          aria-label="Cerrar modal"
          [disabled]="isSubmitting()"
        >
          &times;
        </button>
      </header>

      <div class="modal-body">
        <div class="trigger-summary">
          <p class="summary-label">Disparador:</p>
          <p class="summary-title">{{ trigger().triggerName }}</p>
          <code class="summary-id">{{ trigger().triggerId }}</code>
        </div>

        <div class="transition-indicator">
          <span class="transition-label">Transición de estado:</span>
          <div class="transition-flow">
            <generic-badge
              [tone]="trigger().status === 'ACTIVO' ? 'green' : 'neutral'"
              appearance="solid"
              size="sm"
            >
              {{ trigger().status }}
            </generic-badge>
            <span class="arrow" aria-hidden="true">&rarr;</span>
            <generic-badge
              [tone]="targetStatus() === 'ACTIVO' ? 'green' : 'neutral'"
              appearance="solid"
              size="sm"
            >
              {{ targetStatus() }}
            </generic-badge>
          </div>
        </div>

        @if (isBlockedBySystem()) {
          <div class="warning-callout" role="alert">
            <generic-callout tone="red" title="Operación no permitida">
              <p>Este disparador es obligatorio por política del sistema y no puede desactivarse.</p>
            </generic-callout>
          </div>
        }

        <form [formGroup]="form" (ngSubmit)="onConfirm()" id="status-form" class="status-form">
          <div class="form-field">
            <label for="statusModificationReason" class="field-label">
              Motivo del cambio de estado (Auditoría)
              <span class="required-indicator" aria-hidden="true">*</span>
            </label>
            <textarea
              id="statusModificationReason"
              formControlName="modificationReason"
              rows="3"
              class="field-textarea"
              [class.input-error]="isReasonInvalid()"
              [disabled]="isBlockedBySystem() || isSubmitting()"
              placeholder="Describa el motivo por el cual se activa o desactiva este disparador..."
              aria-describedby="status-reason-error"
            ></textarea>
            @if (isReasonInvalid()) {
              <span id="status-reason-error" class="error-message" role="alert">
                El motivo del cambio de estado es obligatorio para auditoría.
              </span>
            }
          </div>
        </form>
      </div>

      <footer class="modal-footer">
        <generic-button
          variant="ghost"
          size="md"
          (click)="onCancel()"
          [disabled]="isSubmitting()"
        >
          Cancelar
        </generic-button>
        <generic-button
          [variant]="isDeactivating() ? 'secondary' : 'primary'"
          size="md"
          type="submit"
          form="status-form"
          [disabled]="isBlockedBySystem() || isSubmitting()"
        >
          @if (isSubmitting()) {
            Procesando...
          } @else {
            {{ isDeactivating() ? 'Confirmar Desactivación' : 'Confirmar Activación' }}
          }
        </generic-button>
      </footer>
    </div>
  `,
  styles: [
    `
      .modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(17, 24, 39, 0.6);
        backdrop-filter: blur(2px);
        z-index: 110;
      }

      .modal-dialog {
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: 90%;
        max-width: 480px;
        background: var(--tpi-surface, #ffffff);
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-lg, 0.75rem);
        box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
        z-index: 111;
        display: flex;
        flex-direction: column;
      }

      .modal-header {
        padding: 1.25rem 1.5rem;
        border-bottom: 1px solid var(--tpi-border, #e5e7eb);
        display: flex;
        justify-content: space-between;
        align-items: center;
      }

      .modal-title {
        font-size: 1.25rem;
        font-weight: 700;
        margin: 0;
        color: var(--tpi-text, #111827);
      }

      .close-button {
        background: none;
        border: none;
        font-size: 1.5rem;
        line-height: 1;
        cursor: pointer;
        color: var(--tpi-text-secondary, #6b7280);
        padding: 0.25rem;
        border-radius: 0.25rem;
      }

      .close-button:hover:not(:disabled) {
        color: var(--tpi-text, #111827);
      }

      .modal-body {
        padding: 1.5rem;
        display: grid;
        gap: 1.25rem;
      }

      .trigger-summary {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        background: var(--tpi-bg-subtle, #f9fafb);
        padding: 0.75rem 1rem;
        border-radius: var(--tpi-radius-md, 0.375rem);
        border: 1px solid var(--tpi-border, #e5e7eb);
      }

      .summary-label {
        font-size: 0.75rem;
        font-weight: 600;
        text-transform: uppercase;
        color: var(--tpi-text-secondary, #6b7280);
        margin: 0;
      }

      .summary-title {
        font-size: 0.9375rem;
        font-weight: 600;
        color: var(--tpi-text, #111827);
        margin: 0;
      }

      .summary-id {
        font-family: monospace;
        font-size: 0.75rem;
        color: var(--tpi-text-secondary, #4b5563);
      }

      .transition-indicator {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0.25rem 0;
      }

      .transition-label {
        font-size: 0.875rem;
        font-weight: 500;
        color: var(--tpi-text, #374151);
      }

      .transition-flow {
        display: flex;
        align-items: center;
        gap: 0.5rem;
      }

      .arrow {
        color: var(--tpi-text-secondary, #6b7280);
        font-weight: 700;
      }

      .warning-callout {
        margin-top: 0.25rem;
      }

      .status-form {
        display: grid;
        gap: 1rem;
      }

      .form-field {
        display: flex;
        flex-direction: column;
        gap: 0.375rem;
      }

      .field-label {
        font-size: 0.875rem;
        font-weight: 600;
        color: var(--tpi-text, #374151);
      }

      .required-indicator {
        color: var(--tpi-danger, #ef4444);
        margin-left: 0.125rem;
      }

      .field-textarea {
        padding: 0.625rem 0.75rem;
        border: 1px solid var(--tpi-border, #d1d5db);
        border-radius: var(--tpi-radius-md, 0.375rem);
        background: var(--tpi-surface, #ffffff);
        color: var(--tpi-text, #111827);
        font-size: 0.875rem;
        transition: border-color 0.15s ease-in-out;
      }

      .field-textarea:focus {
        outline: none;
        border-color: var(--tpi-primary, #3b82f6);
        box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.15);
      }

      .field-textarea:disabled {
        background: var(--tpi-bg-subtle, #f3f4f6);
        color: var(--tpi-text-secondary, #6b7280);
        cursor: not-allowed;
      }

      .input-error {
        border-color: var(--tpi-danger, #ef4444);
      }

      .error-message {
        font-size: 0.75rem;
        color: var(--tpi-danger, #ef4444);
      }

      .modal-footer {
        padding: 1rem 1.5rem;
        border-top: 1px solid var(--tpi-border, #e5e7eb);
        display: flex;
        justify-content: flex-end;
        gap: 0.75rem;
        background: var(--tpi-bg-subtle, #f9fafb);
        border-bottom-left-radius: var(--tpi-radius-lg, 0.75rem);
        border-bottom-right-radius: var(--tpi-radius-lg, 0.75rem);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TriggerStatusDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  /** Trigger target of the status transition */
  readonly trigger = input.required<NotificationTrigger>();

  /** Emitted when confirmation with valid reason is submitted */
  readonly confirmed = output<string>();

  /** Emitted when the operation is cancelled */
  readonly cancelled = output<void>();

  /** Progress indicator for pending network request */
  readonly isSubmitting = signal(false);

  /** Target status after transition */
  readonly targetStatus = computed<TriggerStatus>(() => {
    return this.trigger().status === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO';
  });

  /** Whether the operation is a deactivation */
  readonly isDeactivating = computed<boolean>(() => {
    return this.trigger().status === 'ACTIVO';
  });

  /** Whether deactivation is blocked because trigger is mandatory by system */
  readonly isBlockedBySystem = computed<boolean>(() => {
    return this.trigger().systemRequired && this.isDeactivating();
  });

  readonly form: FormGroup<StatusForm> = this.fb.group({
    modificationReason: [
      '',
      [Validators.required, Validators.pattern(NON_WHITESPACE_REGEX)],
    ],
  });

  isReasonInvalid(): boolean {
    const control = this.form.controls.modificationReason;
    return control.invalid && (control.dirty || control.touched);
  }

  onConfirm(): void {
    if (this.isBlockedBySystem()) {
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.confirmed.emit(this.form.controls.modificationReason.value.trim());
  }

  onCancel(): void {
    if (!this.isSubmitting()) {
      this.cancelled.emit();
    }
  }
}
