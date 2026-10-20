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

import {
  ButtonVariant,
  GenericButton,
  GenericCallout,
  GenericModal,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { ChatReportsService } from '../../data-access/chat-reports.service';
import type {
  ProfessorReportQueueItem,
  ResolveReportPayload,
  ResolveReportResult,
} from '../../data-access/chat-reports.models';

/**
 * Accessible dialog component enabling professors to resolve reported message incidents
 * by either confirming sanction (ACCEPTED) or dismissing the report (REJECTED), with
 * optional pedagogical feedback up to 500 characters.
 */
@Component({
  selector: 'app-report-resolution-modal',
  standalone: true,
  imports: [OverlayFocusDirective, GenericModal, GenericButton, GenericCallout, GenericTextarea],
  template: `
    <generic-modal
      [open]="open()"
      (openChange)="onOpenChange($event)"
      [title]="modalTitle()"
      [subtitle]="modalSubtitle()"
      [size]="'md'"
      [dismissable]="!isSubmitting()"
      closeLabel="Cerrar diálogo de resolución de denuncia"
    >
      <div class="resolution-modal__body">
        <!-- Error Alert if API call fails -->
        @if (errorMessage()) {
          <div class="resolution-modal__alert">
            <generic-callout tone="red" title="Error al registrar el dictamen">
              <p>{{ errorMessage() }}</p>
            </generic-callout>
          </div>
        }

        <!-- Report Summary Context -->
        @if (report(); as item) {
          <div
            class="resolution-modal__summary"
            role="region"
            aria-label="Resumen del mensaje denunciado"
          >
            <div class="resolution-modal__summary-row">
              <span class="resolution-modal__summary-label">Autor del mensaje:</span>
              <strong class="resolution-modal__summary-val">{{ item.authorName }}</strong>
            </div>
            <div class="resolution-modal__summary-row">
              <span class="resolution-modal__summary-label">Denunciado por:</span>
              <span class="resolution-modal__summary-val">{{ item.reporterName }}</span>
            </div>
            <div class="resolution-modal__summary-row">
              <span class="resolution-modal__summary-label">Mensaje:</span>
              <span class="resolution-modal__summary-msg">"{{ item.reportedContent }}"</span>
            </div>
          </div>
        }

        <!-- Pedagogical / Resolution Feedback (Optional, up to 500 chars) -->
        <div class="resolution-modal__field">
          <generic-textarea
            label="Comentario docente / Justificación (opcional)"
            hint="Ingrese una observación o fundamentación pedagógica para el historial de moderación (máximo 500 caracteres)."
            placeholder="Escriba aquí la justificación o devolución..."
            [rows]="4"
            [showCount]="true"
            [maxLength]="500"
            [error]="isCommentTooLong() ? 'El comentario no puede superar los 500 caracteres.' : ''"
            [disabled]="isSubmitting()"
            [(value)]="comment"
          />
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
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-control);
      background: var(--tpi-surface);
      font-size: var(--fs-caption);
    }

    .resolution-modal__summary-row {
      display: flex;
      gap: 0.5rem;
      align-items: baseline;
    }

    .resolution-modal__summary-label {
      color: var(--tpi-text-secondary);
      font-weight: 500;
      white-space: nowrap;
    }

    .resolution-modal__summary-val {
      color: var(--tpi-text);
    }

    .resolution-modal__summary-msg {
      color: var(--tpi-text);
      font-style: italic;
    }

    .resolution-modal__field {
      display: grid;
      gap: 0.5rem;
    }

    .resolution-modal__label {
      font-size: var(--fs-caption);
      font-weight: 600;
      color: var(--tpi-text);
    }

    .resolution-modal__hint {
      margin: 0;
      font-size: var(--fs-caption);
      color: var(--tpi-text-secondary);
      line-height: 1.4;
    }

    .resolution-modal__textarea {
      width: 100%;
      padding: 0.75rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-control);
      background: var(--tpi-surface);
      color: var(--tpi-text);
      font-size: var(--fs-body);
      font-family: inherit;
      line-height: 1.5;
      resize: vertical;
      box-sizing: border-box;
      outline: none;
      transition: border-color 0.2s ease;
    }

    .resolution-modal__textarea:focus {
      border-color: var(--tpi-primary);
    }

    .resolution-modal__textarea--error {
      border-color: var(--tpi-danger);
    }

    .resolution-modal__counter-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      font-size: var(--fs-caption);
    }

    .resolution-modal__error-msg {
      color: var(--tpi-danger);
      font-weight: 500;
    }

    .resolution-modal__counter {
      color: var(--tpi-text-secondary);
      margin-left: auto;
    }

    .resolution-modal__counter--limit {
      color: var(--tpi-danger);
      font-weight: 600;
    }

    .resolution-modal__footer {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 0.75rem;
      width: 100%;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportResolutionModalComponent {
  private readonly reportsService = inject(ChatReportsService);

  /** Two-way bindable visibility of the modal dialog. */
  readonly open = model<boolean>(false);

  /** The reported item being evaluated. */
  readonly report = input<ProfessorReportQueueItem | null>(null);

  /** Verdict action: ACCEPTED (confirm sanction) or REJECTED (dismiss report). */
  readonly action = input<'ACCEPTED' | 'REJECTED' | null>(null);

  /** Emitted upon successful verdict resolution via HTTP service. */
  readonly resolved = output<ResolveReportResult>();

  /** Emitted when the dialog is cancelled or closed without submitting. */
  readonly cancelled = output<void>();

  /** Pedagogical comment/justification entered by the teacher. */
  readonly comment = signal<string>('');

  /** Submission loading indicator. */
  readonly isSubmitting = signal<boolean>(false);

  /** Error message from server rejection or connection fault. */
  readonly errorMessage = signal<string | null>(null);

  /** Whether the action confirms sanction. */
  readonly isSanction = computed(() => this.action() === 'ACCEPTED');

  /** Dynamic title based on verdict action. */
  readonly modalTitle = computed(() => {
    return this.isSanction() ? 'Confirmar sanción sobre el mensaje' : 'Desestimar denuncia';
  });

  /** Dynamic subtitle explaining consequences. */
  readonly modalSubtitle = computed(() => {
    return this.isSanction()
      ? 'El mensaje denunciado permanecerá bloqueado y se confirmará la infracción.'
      : 'La denuncia será desestimada y el mensaje permanecerá visible en la sala grupal.';
  });

  /** Dynamic label for the submission button. */
  readonly confirmButtonLabel = computed(() => {
    return this.isSanction() ? 'Confirmar sanción' : 'Desestimar denuncia';
  });

  /** Button variant according to verdict severity. */
  readonly confirmButtonVariant = computed<ButtonVariant>(() => {
    return this.isSanction() ? 'danger' : 'secondary';
  });

  /** Trimmed character length of the comment. */
  readonly trimmedLength = computed(() => this.comment().trim().length);

  /** Whether the comment exceeds the 500-char maximum. */
  readonly isCommentTooLong = computed(() => this.trimmedLength() > 500);

  /** Form validity check. */
  readonly isFormValid = computed(() => !this.isCommentTooLong());

  /** Updates comment signal on user input. */
  onCommentInput(event: Event): void {
    const target = event.target as HTMLTextAreaElement;
    this.comment.set(target.value);
    if (this.errorMessage()) {
      this.errorMessage.set(null);
    }
  }

  /** Syncs modal open status with parent and resets state if closed externally. */
  onOpenChange(isOpen: boolean): void {
    this.open.set(isOpen);
    if (!isOpen) {
      this.resetState();
      this.cancelled.emit();
    }
  }

  /** Closes the modal and emits cancellation. */
  onCancel(): void {
    if (this.isSubmitting()) {
      return;
    }
    this.open.set(false);
    this.resetState();
    this.cancelled.emit();
  }

  /** Submits the resolution verdict to the backend. */
  onSubmit(): void {
    const reportItem = this.report();
    const verdict = this.action();

    if (!reportItem || !verdict || !this.isFormValid() || this.isSubmitting()) {
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    const payload: ResolveReportPayload = {
      resolution: verdict,
      comment: this.comment().trim() || undefined,
    };

    this.reportsService.resolveReport(reportItem.reportId, payload).subscribe({
      next: result => {
        this.isSubmitting.set(false);
        this.open.set(false);
        this.resetState();
        this.resolved.emit(result);
      },
      error: (err: unknown) => {
        this.isSubmitting.set(false);
        const detail =
          err instanceof Error
            ? err.message
            : 'Ocurrió un error al registrar el dictamen. Intente nuevamente.';
        this.errorMessage.set(detail);
      },
    });
  }

  private resetState(): void {
    this.comment.set('');
    this.isSubmitting.set(false);
    this.errorMessage.set(null);
  }
}
