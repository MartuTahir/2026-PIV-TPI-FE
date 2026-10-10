import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  input,
  output,
  signal,
  viewChild,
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
 * Accessible confirmation dialog for activating or deactivating a notification trigger (T18, T19).
 * Enforces keyboard trap, Esc dismissal, focus restoration, screen reader announcements,
 * and prevents deactivation of systemRequired triggers.
 */
@Component({
  selector: 'app-trigger-status-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, GenericButton, GenericBadge, GenericCallout],
  template: `
    <div class="modal-backdrop" (click)="onCancel()" aria-hidden="true"></div>
    <div
      #dialogElement
      class="modal-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-dialog-title"
      [attr.aria-describedby]="
        isBlockedBySystem() ? 'system-blocked-callout' : 'trigger-summary-info'
      "
    >
      <header class="modal-header">
        <h2 id="status-dialog-title" class="modal-title">
          {{ isDeactivating() ? 'Pausar Disparador' : 'Activar Disparador' }}
        </h2>
        <button
          type="button"
          class="close-button"
          (click)="onCancel()"
          aria-label="Cerrar diálogo de cambio de estado"
          [disabled]="isSubmitting()"
        >
          &times;
        </button>
      </header>

      <div class="modal-body">
        <div
          id="trigger-summary-info"
          class="trigger-summary"
          role="region"
          aria-label="Datos del disparador seleccionado"
        >
          <p class="summary-label">Disparador:</p>
          <p class="summary-title">{{ trigger().triggerName }}</p>
          <code class="summary-id">{{ trigger().triggerId }}</code>
        </div>

        <div class="transition-indicator" aria-label="Cambio de estado planeado">
          <span class="transition-label">Transición de estado:</span>
          <div class="transition-flow" aria-live="polite">
            <generic-badge
              [tone]="trigger().status === 'ACTIVO' ? 'green' : 'neutral'"
              appearance="solid"
              size="sm"
              [attr.aria-label]="'Estado actual: ' + trigger().status"
            >
              {{ trigger().status }}
            </generic-badge>
            <span class="arrow" aria-hidden="true">&rarr;</span>
            <generic-badge
              [tone]="targetStatus() === 'ACTIVO' ? 'green' : 'neutral'"
              appearance="solid"
              size="sm"
              [attr.aria-label]="'Nuevo estado proyectado: ' + targetStatus()"
            >
              {{ targetStatus() }}
            </generic-badge>
          </div>
        </div>

        @if (isBlockedBySystem()) {
          <div
            id="system-blocked-callout"
            class="warning-callout"
            role="alert"
            aria-live="assertive"
          >
            <generic-callout tone="red" title="Operación no permitida">
              <p>
                Este disparador es obligatorio por política del sistema y no puede desactivarse.
              </p>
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
              #reasonInput
              id="statusModificationReason"
              formControlName="modificationReason"
              rows="3"
              class="field-textarea"
              [class.input-error]="isReasonInvalid()"
              [disabled]="isBlockedBySystem() || isSubmitting()"
              placeholder="Describa el motivo por el cual se activa o desactiva este disparador..."
              aria-required="true"
              [attr.aria-invalid]="isReasonInvalid() ? 'true' : 'false'"
              [attr.aria-describedby]="isReasonInvalid() ? 'status-reason-error' : null"
            ></textarea>
            @if (isReasonInvalid()) {
              <span id="status-reason-error" class="error-message" role="alert" aria-live="polite">
                El motivo del cambio de estado es obligatorio para auditoría.
              </span>
            }
          </div>
        </form>
      </div>

      <footer class="modal-footer">
        <generic-button
          #cancelButton
          variant="ghost"
          size="md"
          (click)="onCancel()"
          [disabled]="isSubmitting()"
          aria-label="Cancelar cambio de estado"
        >
          Cancelar
        </generic-button>
        <generic-button
          [variant]="isDeactivating() ? 'secondary' : 'primary'"
          size="md"
          type="submit"
          form="status-form"
          [disabled]="isBlockedBySystem() || isSubmitting()"
          [attr.aria-label]="
            isBlockedBySystem()
              ? 'Acción deshabilitada: disparador obligatorio del sistema'
              : isDeactivating()
                ? 'Confirmar desactivación del disparador'
                : 'Confirmar activación del disparador'
          "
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
        padding: 0.25rem 0.5rem;
        border-radius: 0.25rem;
        transition: color 0.15s ease-in-out;
      }

      .close-button:hover:not(:disabled) {
        color: var(--tpi-text, #111827);
      }

      .close-button:focus-visible {
        outline: 2px solid var(--tpi-primary, #2563eb);
        outline-offset: 2px;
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

      .field-textarea:focus-visible {
        outline: 2px solid var(--tpi-primary, #2563eb);
        outline-offset: 1px;
        border-color: var(--tpi-primary, #2563eb);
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
export class TriggerStatusDialogComponent implements AfterViewInit {
  private readonly fb = inject(NonNullableFormBuilder);

  /** Trigger target of the status transition */
  readonly trigger = input.required<NotificationTrigger>();

  /** Emitted when confirmation with valid reason is submitted */
  readonly confirmed = output<string>();

  /** Emitted when the operation is cancelled */
  readonly cancelled = output<void>();

  /** Progress indicator for pending network request */
  readonly isSubmitting = signal(false);

  /** Reference to modal dialog container for focus trapping */
  readonly dialogElement = viewChild<ElementRef<HTMLElement>>('dialogElement');

  /** Reference to textarea for initial focus */
  readonly reasonInput = viewChild<ElementRef<HTMLTextAreaElement>>('reasonInput');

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
    modificationReason: ['', [Validators.required, Validators.pattern(NON_WHITESPACE_REGEX)]],
  });

  ngAfterViewInit(): void {
    // Focus the reason textarea or cancel button if blocked (A11Y-13)
    setTimeout(() => {
      if (this.isBlockedBySystem()) {
        const dialog = this.dialogElement()?.nativeElement;
        const closeBtn = dialog?.querySelector<HTMLElement>('.close-button');
        closeBtn?.focus();
      } else {
        this.reasonInput()?.nativeElement.focus();
      }
    });
  }

  /**
   * Closes dialog when Escape key is pressed (A11Y-04).
   */
  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event): void {
    if (!this.isSubmitting()) {
      event.preventDefault();
      event.stopPropagation();
      this.onCancel();
    }
  }

  /**
   * Traps Tab focus inside the active dialog (A11Y-01, A11Y-13).
   */
  @HostListener('keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Tab') {
      return;
    }

    const dialog = this.dialogElement()?.nativeElement;
    if (!dialog) {
      return;
    }

    const focusables = dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );

    if (focusables.length === 0) {
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    if (event.shiftKey) {
      if (document.activeElement === first) {
        event.preventDefault();
        last.focus();
      }
    } else {
      if (document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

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
