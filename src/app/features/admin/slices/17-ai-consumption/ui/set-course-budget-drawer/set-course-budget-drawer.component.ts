import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericButton, GenericDrawer, GenericInput, GenericTextarea } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { isValidUsdAmount } from '../../data-access/decimal-usd';
import { CourseBudgetRequest } from '../../data-access/ai-consumption.models';

/** Highest number of characters the reason accepts. */
export const REASON_MAX_LENGTH = 500;

/** Message shown when the amount is not the shape the service accepts. */
export const INVALID_AMOUNT_MESSAGE = 'El monto debe ser un numero positivo con hasta 4 decimales.';

/** Message shown when the reason is blank. */
export const REASON_REQUIRED_MESSAGE = 'Contanos el motivo del cambio.';

/** Translation key of the message that tells how low the total may go. */
export const MINIMUM_USD_KEY = 'admin.aiConsumption.users.budget.minimumUsd';

/**
 * Drawer where the ADMIN sets the total budget of a course ("Fijar total del curso"). The amount
 * is the whole total, not an increment; it travels as an exact decimal string (`DecimalUsd`) and
 * the `reason` is mandatory. On send it emits the payload; the page performs the `PUT` and reports
 * success or a failure per field (the amount when the service refuses it with `minimum_usd`).
 */
@Component({
  selector: 'app-set-course-budget-drawer',
  standalone: true,
  imports: [
    GenericButton,
    GenericDrawer,
    GenericInput,
    GenericTextarea,
    OverlayFocusDirective,
    TPipe,
  ],
  template: `
    <generic-drawer
      [open]="open()"
      side="right"
      size="sm"
      [title]="'admin.aiConsumption.users.budget.title' | t"
      [subtitle]="'admin.aiConsumption.users.budget.subtitle' | t"
      (closed)="closed.emit()"
    >
      <form
        class="budget-form"
        aria-label="Fijar el total del curso"
        (submit)="$event.preventDefault(); submit()"
      >
        <div class="read-only-course">
          <p class="label">{{ 'admin.aiConsumption.users.budget.courseLabel' | t }}</p>
          <p class="value" [attr.title]="courseId()">
            {{ courseLabel() }}
          </p>
        </div>

        <generic-input
          [label]="'admin.aiConsumption.users.budget.totalLabel' | t"
          [value]="amount()"
          [error]="amountError()"
          [placeholder]="'admin.aiConsumption.users.budget.totalPlaceholder' | t"
          (valueChange)="amount.set($event)"
        />

        <div class="help">
          <p>{{ 'admin.aiConsumption.users.budget.totalHelp' | t }}</p>
        </div>

        <generic-textarea
          [label]="'admin.aiConsumption.users.budget.reasonLabel' | t"
          [value]="reason()"
          [required]="true"
          [showCount]="true"
          [maxLength]="reasonMaxLength"
          [error]="reasonError()"
          [placeholder]="'admin.aiConsumption.users.budget.reasonPlaceholder' | t"
          (valueChange)="reason.set($event)"
        />

        @if (submissionError()) {
          <p class="submission-error" role="alert">{{ submissionError() }}</p>
        }
      </form>

      <div footer>
        <generic-button
          type="button"
          variant="ghost"
          [disabled]="sending()"
          (click)="closed.emit()"
        >
          {{ 'admin.aiConsumption.users.budget.cancel' | t }}
        </generic-button>
        <generic-button type="button" variant="primary" [disabled]="sending()" (click)="submit()">
          {{
            sending()
              ? ('admin.aiConsumption.users.budget.sending' | t)
              : ('admin.aiConsumption.users.budget.save' | t)
          }}
        </generic-button>
      </div>
    </generic-drawer>
  `,
  styles: `
    :host {
      display: block;
    }
    .budget-form {
      display: grid;
      gap: 0.75rem;
    }
    .read-only-course .label {
      margin: 0;
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--tpi-text-secondary);
    }
    .read-only-course .value {
      margin: 0;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.875rem;
    }
    .help p {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--tpi-text-secondary);
    }
    .submission-error {
      margin: 0;
      color: var(--tpi-danger);
      font-size: 0.875rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SetCourseBudgetDrawerComponent {
  private readonly i18n = inject(I18nPort);

  /** Whether the drawer is open. */
  readonly open = input(false);

  /** Course whose total is being set. */
  readonly courseId = input('');

  /** Whether the mutation is in flight (the buttons disable while it runs). */
  readonly sending = input(false);

  /** Failure of the last submission, already translated: shown as an alert at the bottom. */
  readonly submissionError = input('');

  /** Lowest amount the service accepts; shown under the amount field when the last try fell short. */
  readonly minimumUsd = input<string | null>(null);

  /** The admin closed the drawer without sending. */
  readonly closed = output<void>();

  /** The admin sent a valid total; the payload has the amount as an exact string. */
  readonly submitted = output<CourseBudgetRequest>();

  /** Maximum length of the reason, bound to the textarea. */
  protected readonly reasonMaxLength = REASON_MAX_LENGTH;

  readonly amount = signal('');
  readonly reason = signal('');

  readonly amountError = computed(() => {
    const min = this.minimumUsd();
    const value = this.amount();
    if (value && !isValidUsdAmount(value)) {
      return INVALID_AMOUNT_MESSAGE;
    }
    return min ? this.i18n.t(MINIMUM_USD_KEY, { minimum: min }) : '';
  });

  protected readonly reasonError = computed(() =>
    this.reason().trim() === '' ? REASON_REQUIRED_MESSAGE : '',
  );

  /** Short label of the course, so the drawer does not repeat the whole UUID. */
  protected readonly courseLabel = computed(() => {
    const id = this.courseId();
    return id.length <= 12 ? id : `${id.slice(0, 12)}\u2026`;
  });

  /**
   * Emits the payload when the client-side validation passes. The page performs the request, so
   * the values stay here until a success resets them (the page owns the reset through `open`).
   */
  protected submit(): void {
    const value = this.amount().trim();
    if (!isValidUsdAmount(value) || this.reason().trim() === '') {
      return;
    }
    this.submitted.emit({ totalUsd: value, reason: this.reason().trim() });
  }
}
