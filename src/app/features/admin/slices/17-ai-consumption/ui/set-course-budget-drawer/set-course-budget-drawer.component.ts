import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  viewChild,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericConfirmModal,
  GenericDrawer,
  GenericInput,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { compareUsd, DecimalUsd, formatUsd, isValidUsdAmount } from '../../data-access/decimal-usd';
import { CourseBudgetRequest } from '../../data-access/ai-consumption.models';
import { courseLabelOf } from '../../data-access/ai-consumption-format';

/** Highest number of characters the reason accepts. */
export const REASON_MAX_LENGTH = 500;

/** Translation key of the "amount is not a valid shape" message. */
export const INVALID_AMOUNT_KEY = 'admin.aiConsumption.users.budget.invalidAmount';

/** Translation key of the "amount is over the ceiling" message. */
export const MAXIMUM_USD_KEY = 'admin.aiConsumption.users.budget.maximumUsd';

/** Highest total an admin can set: eight integer digits and four decimals. */
export const MAX_TOTAL_USD: DecimalUsd = '99999999.9999';

/** Translation key of the "reason is mandatory" message. */
export const REASON_REQUIRED_KEY = 'admin.aiConsumption.users.budget.reasonRequired';

/** Translation key of the message that tells how low the total may go. */
export const MINIMUM_USD_KEY = 'admin.aiConsumption.users.budget.minimumUsd';

/**
 * Drawer where the ADMIN sets the total budget of a course ("Fijar total del curso"). The amount
 * is the whole total, not an increment; it travels as an exact decimal string (`DecimalUsd`) and
 * the `reason` is mandatory. Saving asks for a confirmation of the course and the total, and only
 * the confirmation emits the payload; the page performs the `PUT` and reports success or a failure
 * per field (the amount when the service refuses it with `minimum_usd`).
 */
@Component({
  selector: 'app-set-course-budget-drawer',
  standalone: true,
  imports: [
    GenericButton,
    GenericConfirmModal,
    GenericDrawer,
    GenericInput,
    GenericTextarea,
    OverlayFocusDirective,
    TPipe,
  ],
  template: `
    <generic-drawer
      [open]="open()"
      [dismissable]="!sending() && !confirmOpen()"
      side="right"
      size="sm"
      [title]="'admin.aiConsumption.users.budget.title' | t"
      [subtitle]="'admin.aiConsumption.users.budget.subtitle' | t"
      (closed)="closed.emit()"
    >
      <form
        class="budget-form"
        [attr.aria-label]="'admin.aiConsumption.users.budget.title' | t"
        (submit)="$event.preventDefault(); submit()"
      >
        <div class="read-only-course">
          <p class="label">{{ 'admin.aiConsumption.users.budget.courseLabel' | t }}</p>
          <p class="value">{{ courseLabel() }}</p>
        </div>

        <generic-input
          #amountControl
          [label]="'admin.aiConsumption.users.budget.totalLabel' | t"
          [value]="amount()"
          [error]="amountError()"
          [placeholder]="'admin.aiConsumption.users.budget.totalPlaceholder' | t"
          inputmode="decimal"
          (valueChange)="onAmountChange($event)"
        />

        <div class="help">
          <p>{{ 'admin.aiConsumption.users.budget.totalHelp' | t }}</p>
        </div>

        <generic-textarea
          #reasonControl
          [label]="'admin.aiConsumption.users.budget.reasonLabel' | t"
          [value]="reason()"
          [required]="true"
          [showCount]="true"
          [maxLength]="reasonMaxLength"
          [error]="reasonError()"
          [placeholder]="'admin.aiConsumption.users.budget.reasonPlaceholder' | t"
          (valueChange)="onReasonChange($event)"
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

    <!-- destructive: focus starts on cancel, so a second Enter from the form never confirms. -->
    <generic-confirm-modal
      destructive
      [(open)]="confirmOpen"
      [title]="'admin.aiConsumption.users.budget.confirmTitle' | t"
      [message]="confirmMessage()"
      [confirmLabel]="'admin.aiConsumption.users.budget.confirm' | t"
      [cancelLabel]="'admin.aiConsumption.users.budget.cancel' | t"
      (confirmed)="send()"
    />
  `,
  styleUrl: './set-course-budget-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SetCourseBudgetDrawerComponent {
  private readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);
  private readonly amountControl = viewChild<GenericInput, ElementRef<HTMLElement>>(
    'amountControl',
    {
      read: ElementRef,
    },
  );
  private readonly reasonControl = viewChild<GenericTextarea, ElementRef<HTMLElement>>(
    'reasonControl',
    {
      read: ElementRef,
    },
  );

  /** Whether the drawer is open. */
  readonly open = input(false);

  /** Course whose total is being set. */
  readonly courseId = input('');

  /** Resolved course names by id, when the caller has them. */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  /** Whether the mutation is in flight (the buttons disable while it runs). */
  readonly sending = input(false);

  /** Failure of the last submission, already translated: shown as an alert at the bottom. */
  readonly submissionError = input('');

  /** Translated validation feedback for the total or reason, cleared when that field is edited. */
  readonly amountSubmissionError = input('');
  readonly reasonSubmissionError = input('');
  readonly fieldEdited = output<'amount' | 'reason'>();

  /** Lowest amount the service accepts; shown under the amount field when the last try fell short. */
  readonly minimumUsd = input<string | null>(null);

  /** The admin closed the drawer without sending. */
  readonly closed = output<void>();

  /** The admin sent a valid total; the payload has the amount as an exact string. */
  readonly submitted = output<CourseBudgetRequest>();

  /** Maximum length of the reason, bound to the textarea. */
  protected readonly reasonMaxLength = REASON_MAX_LENGTH;

  readonly amount = signal('');
  /** Whether the "are you sure" dialog is open. */
  readonly confirmOpen = signal(false);
  readonly reason = signal('');
  /** True once the admin tried to send; the field errors appear after a first attempt. */
  readonly submitAttempted = signal(false);
  /** True once the admin typed anything in the reason; eases the "not touched" state. */
  readonly reasonTouched = signal(false);

  constructor() {
    // A drawer keeps the values of the last submission. Reopening it for another course must
    // start empty, so a leftover total is never sent to a different course by mistake.
    effect(() => {
      if (this.open()) {
        this.amount.set('');
        this.confirmOpen.set(false);
        this.reason.set('');
        this.submitAttempted.set(false);
        this.reasonTouched.set(false);
      }
    });
    effect(() => {
      const amountRejected = this.amountSubmissionError() || this.minimumUsd();
      const reasonRejected = this.reasonSubmissionError();
      if (this.open() && (amountRejected || reasonRejected)) {
        this.focusField(amountRejected ? 'amount' : 'reason');
      }
    });
  }

  /**
   * Error of the amount: an invalid shape, a total over the ceiling, or the minimum when the amount
   * is still below it.
   */
  readonly amountError = computed(() => {
    const min = this.minimumUsd();
    const value = this.amount();
    if (value && !isValidUsdAmount(value)) {
      return this.i18n.t(INVALID_AMOUNT_KEY);
    }
    if (value && compareUsd(value, MAX_TOTAL_USD) > 0) {
      return this.i18n.t(MAXIMUM_USD_KEY, {
        maximum: formatUsd(MAX_TOTAL_USD, this.i18n.locale()),
      });
    }
    if (min && isValidUsdAmount(value) && compareUsd(value.trim(), min) < 0) {
      return this.i18n.t(MINIMUM_USD_KEY, { minimum: formatUsd(min, this.i18n.locale()) });
    }
    return this.amountSubmissionError();
  });

  /** Error of the reason, shown only after the field was touched or a submit was attempted. */
  readonly reasonError = computed(() => {
    if (this.reasonSubmissionError()) return this.reasonSubmissionError();
    if (!this.submitAttempted() && !this.reasonTouched()) {
      return '';
    }
    return this.reason().trim() === '' ? this.i18n.t(REASON_REQUIRED_KEY) : '';
  });

  /** Text of the confirmation: the exact total and the course it applies to. */
  protected readonly confirmMessage = computed(() =>
    this.i18n.t('admin.aiConsumption.users.budget.confirmMessage', {
      course: this.courseLabel(),
      total: formatUsd(this.amount().trim(), this.i18n.locale()),
    }),
  );

  /** Preserve the draft while notifying the page to clear this field's previous rejection. */
  protected onAmountChange(value: string): void {
    this.amount.set(value);
    this.fieldEdited.emit('amount');
  }

  /** Focus the field after kit error markup and confirmation focus restoration have settled. */
  private focusField(field: 'amount' | 'reason'): void {
    afterNextRender(
      () => {
        if (!this.open() || this.confirmOpen()) return;
        const control = field === 'amount' ? this.amountControl() : this.reasonControl();
        control?.nativeElement.querySelector<HTMLElement>('input, textarea')?.focus();
      },
      { injector: this.injector },
    );
  }

  /** Marks the reason as touched, so its error appears once the admin moved on from it. */
  protected onReasonChange(value: string): void {
    this.reason.set(value);
    this.reasonTouched.set(true);
    this.fieldEdited.emit('reason');
  }

  /** Name of the course; never its id. */
  protected readonly courseLabel = computed(() => {
    this.i18n.lang();
    return courseLabelOf(
      this.courseId(),
      this.courseNames(),
      this.i18n.t('admin.aiConsumption.users.courseUnnamed'),
    );
  });

  /**
   * Opens the confirmation when the client-side validation passes; `send` emits the payload. A
   * submission already in flight is ignored (the Enter key fires the form while the buttons are
   * disabled), so one request at a time: without an Idempotency-Key a double submit would mint two
   * budget versions. Marking the form submitted shows the field errors even when nothing was typed.
   */
  protected submit(): void {
    this.submitAttempted.set(true);
    if (this.sending()) {
      return;
    }
    const value = this.amount().trim();
    if (!isValidUsdAmount(value) || this.amountError() !== '' || this.reasonError() !== '') {
      this.focusField(!isValidUsdAmount(value) || this.amountError() ? 'amount' : 'reason');
      return;
    }
    this.confirmOpen.set(true);
  }

  /** The admin confirmed the total: emits the payload. */
  protected send(): void {
    if (this.sending()) {
      return;
    }
    const value = this.amount().trim();
    this.submitted.emit({ totalUsd: value, reason: this.reason().trim() });
  }
}
