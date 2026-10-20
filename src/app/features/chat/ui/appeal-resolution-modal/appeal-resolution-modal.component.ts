import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';

import { ButtonVariant, GenericButton, GenericCallout, GenericModal } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { AppealsService } from '../../data-access/appeals.service';
import type { AppealQueueItem, AppealResolutionResult } from '../../data-access/appeals.models';
import { isPlaceholderPersonName } from '../../data-access/person-name';
import { ResolvedPersonNameComponent } from '../resolved-person-name/resolved-person-name.component';

/**
 * Accessible dialog component enforcing mandatory pedagogical justification (5-500 chars)
 * when resolving a moderation appeal as ACCEPTED or REJECTED (HU 4/7 - T06).
 */
@Component({
  selector: 'app-appeal-resolution-modal',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericModal,
    GenericButton,
    GenericCallout,
    ResolvedPersonNameComponent,
  ],
  template: `
    <generic-modal
      [open]="open()"
      (openChange)="onOpenChange($event)"
      [title]="modalTitle()"
      [subtitle]="modalSubtitle()"
      [size]="'md'"
      [dismissable]="!isSubmitting()"
      closeLabel="Cerrar diálogo de resolución"
    >
      <div class="resolution-modal__body">
        <!-- Error Alert if API call fails -->
        @if (errorMessage()) {
          <div class="resolution-modal__alert">
            <generic-callout tone="danger" title="Error al enviar el dictamen">
              <p>{{ errorMessage() }}</p>
            </generic-callout>
          </div>
        }

        <!-- Appeal Summary Context -->
        @if (appeal(); as item) {
          <div
            class="resolution-modal__summary"
            role="region"
            aria-label="Resumen del mensaje a dictaminar"
          >
            <div class="resolution-modal__summary-row">
              <span class="resolution-modal__summary-label">Estudiante:</span>
              <strong class="resolution-modal__summary-val">
                @if (isPlaceholderPersonName(item.studentName)) {
                  <app-resolved-person-name
                    [userId]="item.studentId"
                    [fallback]="item.studentName"
                  />
                } @else {
                  {{ item.studentName }}
                }
              </strong>
            </div>
            <div class="resolution-modal__summary-row">
              <span class="resolution-modal__summary-label">Mensaje:</span>
              <span class="resolution-modal__summary-msg">"{{ item.blockedContent }}"</span>
            </div>
          </div>
        }

        <!-- Pedagogical Comment Input (BR-01: 5-500 characters required) -->
        <div class="resolution-modal__field">
          <label for="resolution-comment-textarea" class="resolution-modal__label">
            Fundamentación pedagógica del dictamen
            <span class="resolution-modal__required" aria-hidden="true">*</span>
          </label>
          <p id="resolution-comment-hint" class="resolution-modal__hint">
            Ingrese la devolución fundamentando su decisión (mínimo 5 y máximo 500 caracteres). Esta
            devolución será notificada al alumno apelante.
          </p>

          <textarea
            id="resolution-comment-textarea"
            class="resolution-modal__textarea"
            [class.resolution-modal__textarea--error]="hasValidationError()"
            rows="4"
            [value]="comment()"
            (input)="onCommentInput($event)"
            [disabled]="isSubmitting()"
            aria-required="true"
            aria-describedby="resolution-comment-hint char-count-status"
            placeholder="Escriba aquí la justificación pedagógica..."
          ></textarea>

          <div class="resolution-modal__counter-row">
            @if (hasValidationError()) {
              <span class="resolution-modal__error-msg" role="alert">
                {{ validationErrorMessage() }}
              </span>
            } @else {
              <span></span>
            }

            <span
              id="char-count-status"
              class="resolution-modal__char-count"
              [class.resolution-modal__char-count--invalid]="!isCommentLengthValid()"
              aria-live="polite"
            >
              {{ trimmedLength() }} / 500 caracteres (mín. 5)
            </span>
          </div>
        </div>
      </div>

      <!-- Modal Footer with Accessible Controls -->
      <div footer class="resolution-modal__footer">
        <generic-button
          variant="ghost"
          size="md"
          type="button"
          [disabled]="isSubmitting()"
          (click)="onCancel()"
        >
          Cancelar
        </generic-button>

        <generic-button
          [variant]="confirmButtonVariant()"
          size="md"
          type="button"
          [disabled]="!isFormValid() || isSubmitting()"
          (click)="onSubmit()"
        >
          {{ isSubmitting() ? 'Enviando dictamen...' : confirmButtonLabel() }}
        </generic-button>
      </div>
    </generic-modal>
  `,
  styles: `
    .resolution-modal__body {
      display: grid;
      gap: 1.25rem;
      padding: 0.5rem 0;
    }

    .resolution-modal__alert {
      margin-bottom: 0.5rem;
    }

    .resolution-modal__summary {
      display: grid;
      gap: 0.5rem;
      padding: 0.85rem 1rem;
      border: 1px solid var(--tpi-border, #374151);
      border-radius: var(--radius-control, 0.375rem);
      background: rgba(17, 24, 39, 0.6);
      font-size: 0.875rem;
    }

    .resolution-modal__summary-row {
      display: flex;
      gap: 0.5rem;
      align-items: baseline;
    }

    .resolution-modal__summary-label {
      color: var(--tpi-text-secondary, #9ca3af);
      font-weight: 500;
      white-space: nowrap;
    }

    .resolution-modal__summary-val {
      color: var(--tpi-text, #ffffff);
    }

    .resolution-modal__summary-msg {
      color: #fca5a5;
      font-style: italic;
    }

    .resolution-modal__field {
      display: grid;
      gap: 0.35rem;
    }

    .resolution-modal__label {
      font-size: 0.9rem;
      font-weight: 600;
      color: var(--tpi-text, #ffffff);
    }

    .resolution-modal__required {
      color: var(--tpi-danger, #ef4444);
    }

    .resolution-modal__hint {
      margin: 0 0 0.5rem;
      font-size: 0.8rem;
      line-height: 1.4;
      color: var(--tpi-text-secondary, #9ca3af);
    }

    .resolution-modal__textarea {
      width: 100%;
      box-sizing: border-box;
      padding: 0.75rem;
      border: 1px solid var(--tpi-border, #4b5563);
      border-radius: var(--radius-control, 0.375rem);
      background: var(--tpi-surface, #1f2937);
      color: var(--tpi-text, #f9fafb);
      font-family: inherit;
      font-size: 0.9rem;
      line-height: 1.5;
      resize: vertical;
      outline: none;
      transition: border-color 0.2s ease;
    }

    .resolution-modal__textarea:focus {
      border-color: var(--tpi-primary, #6366f1);
      box-shadow: 0 0 0 1px var(--tpi-primary, #6366f1);
    }

    .resolution-modal__textarea--error {
      border-color: var(--tpi-danger, #ef4444);
    }

    .resolution-modal__counter-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
      margin-top: 0.25rem;
    }

    .resolution-modal__error-msg {
      font-size: 0.8rem;
      color: var(--tpi-danger, #ef4444);
    }

    .resolution-modal__char-count {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary, #9ca3af);
      margin-left: auto;
    }

    .resolution-modal__char-count--invalid {
      color: var(--tpi-warning, #f59e0b);
    }

    .resolution-modal__footer {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      width: 100%;
      padding-top: 0.75rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppealResolutionModalComponent {
  protected readonly isPlaceholderPersonName = isPlaceholderPersonName;
  private readonly appealsService = inject(AppealsService);

  /** Two-way bindable visibility of the modal dialog. */
  readonly open = model<boolean>(false);

  /** The appeal item being resolved. */
  readonly appeal = input<AppealQueueItem | null>(null);

  /** Verdict action to apply: ACCEPTED (enable message) or REJECTED (keep blocked). */
  readonly action = input<'ACCEPTED' | 'REJECTED' | null>(null);

  /** Emits when appeal resolution completes successfully. */
  readonly resolved = output<AppealResolutionResult>();

  /** Emits when the modal is closed or cancelled. */
  readonly cancelled = output<void>();

  /** The user's input comment text. */
  readonly comment = signal<string>('');

  /** Submission in flight indicator. */
  readonly isSubmitting = signal<boolean>(false);

  /** Backend or network error message. */
  readonly errorMessage = signal<string | null>(null);

  /** Trimmed character count. */
  readonly trimmedLength = computed(() => {
    return this.comment().trim().length;
  });

  /** Whether the comment meets the 5-500 characters constraint. */
  readonly isCommentLengthValid = computed(() => {
    const len = this.trimmedLength();
    return len >= 5 && len <= 500;
  });

  /** Whether the full form is ready to submit. */
  readonly isFormValid = computed(() => {
    return !!this.appeal() && !!this.action() && this.isCommentLengthValid();
  });

  /** Has validation error if user started typing but hasn't reached 5 chars. */
  readonly hasValidationError = computed(() => {
    const len = this.trimmedLength();
    return len > 0 && len < 5;
  });

  /** Error message displayed under the textarea. */
  readonly validationErrorMessage = computed(() => {
    if (this.trimmedLength() > 0 && this.trimmedLength() < 5) {
      return 'El comentario debe contener al menos 5 caracteres.';
    }
    return '';
  });

  /** Dynamic title based on verdict action. */
  readonly modalTitle = computed(() => {
    if (this.action() === 'ACCEPTED') {
      return 'Aprobar mensaje y publicar en sala';
    }
    return 'Ratificar bloqueo del mensaje';
  });

  /** Subtitle providing context to the professor. */
  readonly modalSubtitle = computed(() => {
    if (this.action() === 'ACCEPTED') {
      return 'El mensaje será habilitado en la sala de chat y se sobreseerá el incidente.';
    }
    return 'El mensaje permanecerá bloqueado y se confirmará la sanción disciplinaria.';
  });

  /** Label for the confirmation button. */
  readonly confirmButtonLabel = computed(() => {
    if (this.action() === 'ACCEPTED') {
      return 'Confirmar y Habilitar en Sala';
    }
    return 'Confirmar y Mantener Bloqueo';
  });

  /** Button variant: green for accept, red for reject. */
  readonly confirmButtonVariant = computed<ButtonVariant>(() => {
    return this.action() === 'ACCEPTED' ? 'success' : 'danger';
  });

  /** Updates comment text signal from input event. */
  onCommentInput(event: Event): void {
    const target = event.target as HTMLTextAreaElement;
    this.comment.set(target.value);
    this.errorMessage.set(null);
  }

  /** Syncs open state changes from GenericModal. */
  onOpenChange(isOpen: boolean): void {
    this.open.set(isOpen);
    if (!isOpen) {
      this.resetState();
      this.cancelled.emit();
    }
  }

  /** Cancels and closes the modal. */
  onCancel(): void {
    this.open.set(false);
    this.resetState();
    this.cancelled.emit();
  }

  /** Submits the resolution PATCH request. */
  onSubmit(): void {
    const appealItem = this.appeal();
    const resolutionAction = this.action();

    if (!appealItem || !resolutionAction || !this.isCommentLengthValid() || this.isSubmitting()) {
      return;
    }

    const comment = this.comment().trim();
    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    this.appealsService
      .resolveAppeal(appealItem.appealId, {
        resolutionStatus: resolutionAction,
        resolutionComment: comment,
      })
      .subscribe({
        next: (result: AppealResolutionResult) => {
          this.isSubmitting.set(false);
          this.open.set(false);
          this.resetState();
          const fromServer = result?.resolutionComment?.trim();
          let resolutionComment = comment;
          if (fromServer) resolutionComment = fromServer;
          this.resolved.emit({
            ...result,
            status: result?.status ?? resolutionAction,
            resolutionComment,
          });
        },
        error: (err: { message?: string; error?: { message?: string } }) => {
          this.isSubmitting.set(false);
          const detail =
            err.error?.message ??
            err.message ??
            'Ocurrió un error inesperado al procesar el dictamen.';
          this.errorMessage.set(readableAppealError(detail));
        },
      });
  }

  private resetState(): void {
    this.comment.set('');
    this.errorMessage.set(null);
    this.isSubmitting.set(false);
  }
}

/** A Java exception name or package that leaked into the message, not a sentence for people. */
const RAW_EXCEPTION = /\b(?:java|javax|org|com)\.[a-z]+\.[\w.]*|\w+Exception\b/;

/**
 * Turns the backend errors that are not meant for people into a sentence. Any other
 * message, such as a permission error, reaches the teacher as the backend wrote it.
 */
function readableAppealError(detail: string): string {
  if (/cannot resolve an appeal that is not in pending/i.test(detail)) {
    return 'Esta apelación ya fue resuelta. Actualizá la lista para ver el resultado.';
  }
  if (RAW_EXCEPTION.test(detail)) {
    return 'No se pudo enviar el dictamen. Probá de nuevo en unos segundos.';
  }
  return detail;
}
