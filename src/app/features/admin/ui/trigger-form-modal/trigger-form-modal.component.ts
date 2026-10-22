import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, NonNullableFormBuilder, Validators } from '@angular/forms';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericInput,
  GenericModal,
  GenericSelect,
  GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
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

/** Channels a trigger can notify through; only the in-app one exists today. */
const CHANNEL_OPTIONS: GenericSelectOption[] = [{ value: 'IN_APP', label: 'En la app' }];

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
 * mandatory audit modification reasons and resilient backend error handling (T17, T18, T19).
 * Built on `GenericModal` and the kit fields: focus in, trap, Esc and focus return come from the
 * kit and `OverlayFocusDirective`; the reactive form keeps owning the values and validation.
 */
@Component({
  selector: 'app-trigger-form-modal',
  standalone: true,
  imports: [
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericInput,
    GenericModal,
    GenericSelect,
    GenericTextarea,
    OverlayFocusDirective,
  ],
  template: `
    <generic-modal
      [open]="true"
      size="md"
      [title]="mode() === 'create' ? 'Nuevo Disparador de Notificación' : 'Editar Disparador'"
      closeLabel="Cerrar formulario modal"
      [dismissable]="!isSubmitting()"
      (closed)="onCancel()"
    >
      <form
        id="trigger-form"
        class="trigger-form"
        novalidate
        (submit)="$event.preventDefault(); onSubmit()"
      >
        @if (errorMessage()) {
          <generic-callout
            id="form-server-error"
            class="error-banner"
            tone="danger"
            [title]="'Error en la operación'"
          >
            {{ errorMessage() }}
          </generic-callout>
        }

        <generic-input
          class="field-trigger-id"
          label="Identificador (Trigger ID)"
          placeholder="EJ: NUEVO_DESAFIO_PUBLICADO"
          [required]="true"
          [value]="form.controls.triggerId.value"
          [disabled]="form.controls.triggerId.disabled"
          [hint]="mode() === 'edit' ? 'El identificador no puede modificarse una vez creado.' : ''"
          [error]="triggerIdError()"
          (valueChange)="onFieldChange('triggerId', $event)"
        />

        <generic-input
          class="field-trigger-name"
          label="Nombre Descriptivo"
          placeholder="Ej: Aviso de nuevo desafío disponible"
          [required]="true"
          [value]="form.controls.triggerName.value"
          [error]="isFieldInvalid('triggerName') ? 'El nombre del disparador es obligatorio.' : ''"
          (valueChange)="onFieldChange('triggerName', $event)"
        />

        <div class="template-field">
          @if (mode() === 'edit' && trigger()?.templateId) {
            <p class="current-template-box">
              <span class="current-template-label">Plantilla actual:</span>
              <code class="current-template-value">{{ trigger()?.templateId }}</code>
            </p>
          }
          <generic-input
            class="field-template-id"
            [label]="
              mode() === 'edit'
                ? 'Reasignar Plantilla (Template ID)'
                : 'Plantilla Asignada (Template ID)'
            "
            placeholder="Ej: TPL_DESAFIO_PUBLICADO"
            [required]="true"
            [value]="form.controls.templateId.value"
            [error]="isFieldInvalid('templateId') ? 'La plantilla asociada es obligatoria.' : ''"
            (valueChange)="onFieldChange('templateId', $event)"
          />
        </div>

        <div class="form-row">
          <generic-select
            class="field-status"
            label="Estado"
            [required]="true"
            [options]="statusOptions()"
            [value]="form.controls.status.value"
            [hint]="
              trigger()?.systemRequired
                ? 'Disparador obligatorio del sistema: no puede desactivarse.'
                : ''
            "
            (valueChange)="onFieldChange('status', $event)"
          />

          <generic-select
            class="field-channel"
            label="Canal"
            [required]="true"
            [options]="channelOptions"
            [value]="form.controls.channel.value"
            (valueChange)="onFieldChange('channel', $event)"
          />
        </div>

        <generic-textarea
          class="field-reason"
          label="Motivo de la Operación (Auditoría)"
          placeholder="Describa el motivo por el cual se da de alta o modifica este disparador..."
          [required]="true"
          [rows]="3"
          [value]="form.controls.modificationReason.value"
          [error]="
            isFieldInvalid('modificationReason')
              ? 'El motivo de la operación es obligatorio para auditoría.'
              : ''
          "
          (valueChange)="onFieldChange('modificationReason', $event)"
        />
      </form>

      <div footer class="modal-footer">
        <generic-button variant="ghost" [disabled]="isSubmitting()" (click)="onCancel()">
          Cancelar
        </generic-button>
        <!-- The footer slot sits outside the <form>: a native submit button tied to it with
             form="trigger-form" keeps Enter in any field submitting the form. -->
        <button
          genericButton
          type="submit"
          form="trigger-form"
          variant="primary"
          [disabled]="isSubmitting()"
          [attr.aria-label]="
            mode() === 'create' ? 'Crear nuevo disparador' : 'Guardar cambios del disparador'
          "
        >
          @if (isSubmitting()) {
            Guardando...
          } @else {
            {{ mode() === 'create' ? 'Crear Disparador' : 'Guardar Cambios' }}
          }
        </button>
      </div>
    </generic-modal>
  `,
  styles: [
    `
      .trigger-form {
        display: grid;
        gap: var(--space-4);
      }

      .template-field {
        display: grid;
        gap: var(--space-2);
      }

      .form-row {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(12rem, 100%), 1fr));
        gap: var(--space-4);
      }

      .current-template-box {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2);
        margin: 0;
        font-size: var(--fs-small);
      }

      .current-template-label {
        color: var(--tpi-text-secondary);
      }

      .current-template-value {
        font-family: var(--font-mono);
        color: var(--tpi-text);
      }

      .modal-footer {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: var(--space-3);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TriggerFormModalComponent implements AfterViewInit {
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

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Options of the channel select. */
  readonly channelOptions = CHANNEL_OPTIONS;

  /** Options of the status select: a mandatory trigger cannot be paused. */
  readonly statusOptions = computed<GenericSelectOption[]>(() => {
    const locked = this.trigger()?.systemRequired ?? false;
    return [
      { value: 'ACTIVO', label: 'ACTIVO' },
      {
        value: 'INACTIVO',
        label: locked ? 'INACTIVO (Bloqueado por sistema)' : 'INACTIVO',
        disabled: locked,
      },
    ];
  });

  /** Reactive form definition */
  readonly form: FormGroup<TriggerForm> = this.fb.group({
    triggerId: ['', [Validators.required, Validators.pattern(UPPER_SNAKE_CASE_REGEX)]],
    triggerName: ['', [Validators.required, Validators.pattern(NON_WHITESPACE_REGEX)]],
    templateId: ['', [Validators.required, Validators.pattern(NON_WHITESPACE_REGEX)]],
    status: ['ACTIVO' as TriggerStatus, [Validators.required]],
    channel: ['IN_APP' as NotificationChannel, [Validators.required]],
    modificationReason: ['', [Validators.required, Validators.pattern(NON_WHITESPACE_REGEX)]],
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

  ngAfterViewInit(): void {
    // Move focus to the first editable field (A11Y-13). Runs after the overlay's own initial
    // focus, which would otherwise land on the close button.
    setTimeout(() => {
      const field = this.mode() === 'create' ? '.field-trigger-id' : '.field-trigger-name';
      this.host.nativeElement.querySelector<HTMLElement>(`${field} input`)?.focus();
    });
  }

  /** Writes a value typed in a kit field into the form, which owns validation. */
  onFieldChange(field: keyof TriggerForm, value: string): void {
    const control = this.form.get(field);
    control?.setValue(value);
    control?.markAsDirty();
  }

  /** Error text of the trigger id field, empty while it is valid or untouched. */
  triggerIdError(): string {
    if (!this.isFieldInvalid('triggerId')) {
      return '';
    }
    return this.form.controls.triggerId.errors?.['required']
      ? 'El identificador del disparador es obligatorio.'
      : 'Debe respetar el formato UPPER_SNAKE_CASE (ej: NUEVO_DESAFIO).';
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
        error: (err: unknown) => {
          this.isSubmitting.set(false);
          const errorPayload = err as
            { error?: { code?: string; message?: string }; message?: string } | undefined;
          const serverMsg =
            errorPayload?.error?.message ??
            errorPayload?.message ??
            'Ocurrió un error al intentar dar de alta el disparador.';
          this.errorMessage.set(serverMsg);
        },
      });
    } else {
      const current = this.trigger();
      if (current?.systemRequired && this.form.controls.status.value === 'INACTIVO') {
        this.isSubmitting.set(false);
        this.errorMessage.set(
          'Este disparador es obligatorio por política del sistema y no puede desactivarse.',
        );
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
        error: (err: unknown) => {
          this.isSubmitting.set(false);
          const errorPayload = err as
            { error?: { code?: string; message?: string }; message?: string } | undefined;
          const serverCode = errorPayload?.error?.code;
          const serverMsg =
            serverCode === 'SYSTEM_TRIGGER_CANNOT_BE_DISABLED'
              ? 'El disparador es obligatorio para el sistema y no puede ser desactivado.'
              : serverCode === 'TEMPLATE_NOT_FOUND'
                ? 'La plantilla especificada no existe en el catálogo.'
                : serverCode === 'TEMPLATE_NOT_APPROVED'
                  ? 'La plantilla asociada debe estar en estado APROBADA.'
                  : serverCode === 'TEMPLATE_NOT_ACTIVE'
                    ? 'La plantilla asociada no se encuentra activa.'
                    : (errorPayload?.error?.message ??
                      errorPayload?.message ??
                      'Ocurrió un error al intentar actualizar el disparador.');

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
