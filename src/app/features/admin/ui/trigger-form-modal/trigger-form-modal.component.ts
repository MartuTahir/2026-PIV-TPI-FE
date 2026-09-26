import {
  ChangeDetectionStrategy,
  Component,
  effect,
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

import { GenericButton, GenericCallout } from '@2026-p4-fe/ui';

import {
  CreateNotificationTriggerRequest,
  NotificationChannel,
  NotificationTrigger,
  TriggerStatus,
  UpdateNotificationTriggerRequest,
} from '../../data-access/notification-trigger.models';
import { NotificationTriggerService } from '../../data-access/notification-trigger.service';

/** Pattern for uppercase snake_case trigger identifiers */
const UPPER_SNAKE_CASE_REGEX = /^[A-Z][A-Z0-9_]*$/;
/** Non-whitespace character pattern */
const NON_WHITESPACE_REGEX = /.*\S.*/;

interface TriggerForm {
  triggerId: FormControl<string>;
  triggerName: FormControl<string>;
  templateId: FormControl<string>;
  status: FormControl<TriggerStatus>;
  channel: FormControl<NotificationChannel>;
  modificationReason: FormControl<string>;
}

/**
 * Reusable modal form component supporting CREATE and EDIT modes for notification triggers.
 * Enforces client-side validation, immutable trigger identifiers during edit,
 * mandatory audit modification reasons, and resilient backend error handling.
 */
@Component({
  selector: 'app-trigger-form-modal',
  standalone: true,
  imports: [ReactiveFormsModule, GenericButton, GenericCallout],
  template: `
    <div class="modal-backdrop" (click)="onCancel()" (keydown.escape)="onCancel()"></div>
    <div
      class="modal-dialog"
      role="dialog"
      aria-modal="true"
      [attr.aria-labelledby]="mode() === 'create' ? 'create-title' : 'edit-title'"
    >
      <header class="modal-header">
        <h2 [id]="mode() === 'create' ? 'create-title' : 'edit-title'" class="modal-title">
          {{ mode() === 'create' ? 'Nuevo Disparador de Notificación' : 'Editar Disparador' }}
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
        @if (errorMessage()) {
          <div class="error-banner" role="alert">
            <generic-callout tone="red" title="Error en la operación">
              <p>{{ errorMessage() }}</p>
            </generic-callout>
          </div>
        }

        <form [formGroup]="form" (ngSubmit)="onSubmit()" class="trigger-form" id="trigger-form">
          <!-- Trigger ID -->
          <div class="form-field">
            <label for="triggerId" class="field-label">
              Identificador (Trigger ID)
              <span class="required-indicator" aria-hidden="true">*</span>
            </label>
            <input
              id="triggerId"
              type="text"
              formControlName="triggerId"
              class="field-input"
              [class.input-error]="isFieldInvalid('triggerId')"
              placeholder="EJ: NUEVO_DESAFIO_PUBLICADO"
              aria-describedby="triggerId-error"
            />
            @if (isFieldInvalid('triggerId')) {
              <span id="triggerId-error" class="error-message" role="alert">
                @if (form.controls.triggerId.errors?.['required']) {
                  El identificador del disparador es obligatorio.
                } @else if (form.controls.triggerId.errors?.['pattern']) {
                  Debe respetar el formato UPPER_SNAKE_CASE (ej: NUEVO_DESAFIO).
                }
              </span>
            }
            @if (mode() === 'edit') {
              <span class="help-text">El identificador no puede modificarse una vez creado.</span>
            }
          </div>

          <!-- Trigger Name -->
          <div class="form-field">
            <label for="triggerName" class="field-label">
              Nombre Descriptivo
              <span class="required-indicator" aria-hidden="true">*</span>
            </label>
            <input
              id="triggerName"
              type="text"
              formControlName="triggerName"
              class="field-input"
              [class.input-error]="isFieldInvalid('triggerName')"
              placeholder="Ej: Aviso de nuevo desafío disponible"
              aria-describedby="triggerName-error"
            />
            @if (isFieldInvalid('triggerName')) {
              <span id="triggerName-error" class="error-message" role="alert">
                El nombre del disparador es obligatorio.
              </span>
            }
          </div>

          <!-- Template ID -->
          <div class="form-field">
            <label for="templateId" class="field-label">
              {{ mode() === 'edit' ? 'Reasignar Plantilla (Template ID)' : 'Plantilla Asignada (Template ID)' }}
              <span class="required-indicator" aria-hidden="true">*</span>
            </label>
            @if (mode() === 'edit' && trigger()?.templateId) {
              <div class="current-template-box">
                <span class="current-template-label">Plantilla actual:</span>
                <code class="current-template-value">{{ trigger()?.templateId }}</code>
              </div>
            }
            <input
              id="templateId"
              type="text"
              formControlName="templateId"
              class="field-input"
              [class.input-error]="isFieldInvalid('templateId')"
              placeholder="Ej: TPL_DESAFIO_PUBLICADO"
              aria-describedby="templateId-error"
            />
            @if (isFieldInvalid('templateId')) {
              <span id="templateId-error" class="error-message" role="alert">
                La plantilla asociada es obligatoria.
              </span>
            }
          </div>

          <!-- Status & Channel row -->
          <div class="form-row">
            <div class="form-field">
              <label for="status" class="field-label">
                Estado
                <span class="required-indicator" aria-hidden="true">*</span>
              </label>
              <select id="status" formControlName="status" class="field-select">
                <option value="ACTIVO">ACTIVO</option>
                <option value="INACTIVO" [disabled]="trigger()?.systemRequired">
                  INACTIVO {{ trigger()?.systemRequired ? '(Bloqueado por sistema)' : '' }}
                </option>
              </select>
              @if (trigger()?.systemRequired) {
                <span class="system-warning">
                  Disparador obligatorio del sistema: no puede desactivarse.
                </span>
              }
            </div>

            <div class="form-field">
              <label for="channel" class="field-label">
                Canal
                <span class="required-indicator" aria-hidden="true">*</span>
              </label>
              <select id="channel" formControlName="channel" class="field-select">
                <option value="IN_APP">IN_APP</option>
              </select>
            </div>
          </div>

          <!-- Modification Reason (Auditing) -->
          <div class="form-field">
            <label for="modificationReason" class="field-label">
              Motivo de la Operación (Auditoría)
              <span class="required-indicator" aria-hidden="true">*</span>
            </label>
            <textarea
              id="modificationReason"
              formControlName="modificationReason"
              rows="3"
              class="field-textarea"
              [class.input-error]="isFieldInvalid('modificationReason')"
              placeholder="Describa el motivo por el cual se da de alta o modifica este disparador..."
              aria-describedby="reason-error"
            ></textarea>
            @if (isFieldInvalid('modificationReason')) {
              <span id="reason-error" class="error-message" role="alert">
                El motivo de la operación es obligatorio para auditoría.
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
          variant="primary"
          size="md"
          type="submit"
          form="trigger-form"
          [disabled]="isSubmitting()"
        >
          @if (isSubmitting()) {
            Guardando...
          } @else {
            {{ mode() === 'create' ? 'Crear Disparador' : 'Guardar Cambios' }}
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
        z-index: 100;
      }

      .modal-dialog {
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: 90%;
        max-width: 540px;
        max-height: 90vh;
        overflow-y: auto;
        background: var(--tpi-surface, #ffffff);
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-lg, 0.75rem);
        box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
        z-index: 101;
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
        flex: 1;
      }

      .error-banner {
        margin-bottom: 1.25rem;
      }

      .trigger-form {
        display: grid;
        gap: 1.25rem;
      }

      .form-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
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

      .field-input,
      .field-select,
      .field-textarea {
        padding: 0.625rem 0.75rem;
        border: 1px solid var(--tpi-border, #d1d5db);
        border-radius: var(--tpi-radius-md, 0.375rem);
        background: var(--tpi-surface, #ffffff);
        color: var(--tpi-text, #111827);
        font-size: 0.875rem;
        transition: border-color 0.15s ease-in-out;
      }

      .field-input:focus,
      .field-select:focus,
      .field-textarea:focus {
        outline: none;
        border-color: var(--tpi-primary, #3b82f6);
        box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.15);
      }

      .field-input:disabled {
        background: var(--tpi-bg-subtle, #f3f4f6);
        color: var(--tpi-text-secondary, #6b7280);
        cursor: not-allowed;
      }

      .current-template-box {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        background: var(--tpi-bg-subtle, #f9fafb);
        padding: 0.375rem 0.625rem;
        border-radius: var(--tpi-radius-md, 0.375rem);
        border: 1px solid var(--tpi-border, #e5e7eb);
        margin-bottom: 0.25rem;
      }

      .current-template-label {
        font-size: 0.75rem;
        color: var(--tpi-text-secondary, #6b7280);
      }

      .current-template-value {
        font-family: monospace;
        font-size: 0.75rem;
        font-weight: 600;
        color: var(--tpi-text, #111827);
      }

      .system-warning {
        font-size: 0.75rem;
        color: var(--tpi-warning, #d97706);
        margin-top: 0.25rem;
      }

      .input-error {
        border-color: var(--tpi-danger, #ef4444);
      }

      .error-message {
        font-size: 0.75rem;
        color: var(--tpi-danger, #ef4444);
      }

      .help-text {
        font-size: 0.75rem;
        color: var(--tpi-text-secondary, #6b7280);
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
export class TriggerFormModalComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly triggerService = inject(NotificationTriggerService);

  /** Mode of operation: create new trigger or edit existing */
  readonly mode = input.required<'create' | 'edit'>();

  /** Current trigger data when in 'edit' mode */
  readonly trigger = input<NotificationTrigger | null>(null);

  /** Emitted when creation or edition completes successfully */
  readonly saved = output<void>();

  /** Emitted when the user cancels or closes the dialog */
  readonly cancelled = output<void>();

  /** Submission in progress indicator */
  readonly isSubmitting = signal(false);

  /** Server error message banner */
  readonly errorMessage = signal<string | null>(null);

  /** Reactive form definition */
  readonly form: FormGroup<TriggerForm> = this.fb.group({
    triggerId: [
      '',
      [Validators.required, Validators.pattern(UPPER_SNAKE_CASE_REGEX)],
    ],
    triggerName: [
      '',
      [Validators.required, Validators.pattern(NON_WHITESPACE_REGEX)],
    ],
    templateId: [
      '',
      [Validators.required, Validators.pattern(NON_WHITESPACE_REGEX)],
    ],
    status: ['ACTIVO' as TriggerStatus, [Validators.required]],
    channel: ['IN_APP' as NotificationChannel, [Validators.required]],
    modificationReason: [
      '',
      [Validators.required, Validators.pattern(NON_WHITESPACE_REGEX)],
    ],
  });

  constructor() {
    // Populate or adapt the form based on mode and trigger inputs
    effect(() => {
      const currentMode = this.mode();
      const currentTrigger = this.trigger();

      if (currentMode === 'edit' && currentTrigger) {
        this.form.controls.triggerId.setValue(currentTrigger.triggerId);
        this.form.controls.triggerId.disable();
        this.form.controls.triggerName.setValue(currentTrigger.triggerName);
        this.form.controls.templateId.setValue(currentTrigger.templateId);
        this.form.controls.status.setValue(currentTrigger.status);
        this.form.controls.channel.setValue(currentTrigger.channel);
        this.form.controls.modificationReason.setValue('');
      } else {
        this.form.controls.triggerId.enable();
      }
    });
  }

  /**
   * Helper to determine whether a form field should visually display validation errors.
   */
  isFieldInvalid(fieldName: keyof TriggerForm): boolean {
    const control = this.form.get(fieldName);
    return !!control && control.invalid && (control.dirty || control.touched);
  }

  /**
   * Handles user submission of the form.
   */
  onSubmit(): void {
    this.errorMessage.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);

    if (this.mode() === 'create') {
      const payload: CreateNotificationTriggerRequest = {
        triggerId: this.form.controls.triggerId.value.trim(),
        triggerName: this.form.controls.triggerName.value.trim(),
        templateId: this.form.controls.templateId.value.trim(),
        status: this.form.controls.status.value,
        channel: this.form.controls.channel.value,
        modificationReason: this.form.controls.modificationReason.value.trim(),
      };

      this.triggerService.createTrigger(payload).subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.saved.emit();
        },
        error: err => {
          this.isSubmitting.set(false);
          const serverMsg =
            err?.error?.message ??
            err?.message ??
            'Ocurrió un error al intentar dar de alta el disparador.';
          this.errorMessage.set(serverMsg);
        },
      });
    } else {
      const current = this.trigger();
      if (current?.systemRequired && this.form.controls.status.value === 'INACTIVO') {
        this.isSubmitting.set(false);
        this.errorMessage.set('Este disparador es obligatorio por política del sistema y no puede desactivarse.');
        return;
      }

      const targetId = current?.triggerId ?? this.form.controls.triggerId.value;
      const payload: UpdateNotificationTriggerRequest = {
        triggerName: this.form.controls.triggerName.value.trim(),
        templateId: this.form.controls.templateId.value.trim(),
        status: this.form.controls.status.value,
        channel: this.form.controls.channel.value,
        modificationReason: this.form.controls.modificationReason.value.trim(),
      };

      this.triggerService.updateTrigger(targetId, payload).subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.saved.emit();
        },
        error: err => {
          this.isSubmitting.set(false);
          const serverCode = err?.error?.code;
          const serverMsg =
            serverCode === 'SYSTEM_TRIGGER_CANNOT_BE_DISABLED'
              ? 'El disparador es obligatorio para el sistema y no puede ser desactivado.'
              : serverCode === 'TEMPLATE_NOT_FOUND'
                ? 'La plantilla especificada no existe en el catálogo.'
                : serverCode === 'TEMPLATE_NOT_APPROVED'
                  ? 'La plantilla asociada debe estar en estado APROBADA.'
                  : serverCode === 'TEMPLATE_NOT_ACTIVE'
                    ? 'La plantilla asociada no se encuentra activa.'
                    : err?.error?.message ??
                      err?.message ??
                      'Ocurrió un error al intentar actualizar el disparador.';

          if (serverCode === 'SYSTEM_TRIGGER_CANNOT_BE_DISABLED' || current?.systemRequired) {
            this.form.controls.status.setValue('ACTIVO');
          }
          this.errorMessage.set(serverMsg);
        },
      });
    }
  }

  /**
   * Handles user cancellation.
   */
  onCancel(): void {
    if (!this.isSubmitting()) {
      this.cancelled.emit();
    }
  }
}
