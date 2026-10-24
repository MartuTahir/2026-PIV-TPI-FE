import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericButton, GenericDrawer, GenericInput, GenericTextarea } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { CeilingRequest } from '../../data-access/ai-consumption.models';
import {
  compareUsd,
  DecimalUsd,
  formatUsd,
  formatUsdRounded,
  isValidUsdAmount,
} from '../../data-access/decimal-usd';

const KEYS = 'admin.aiConsumption.summary.ceiling.edit';

/** Highest ceiling an admin can set: eight integer digits and four decimals. */
const MAX_CEILING_USD: DecimalUsd = '99999999.9999';

/** Highest number of characters the reason accepts. */
const REASON_MAX_LENGTH = 500;

/**
 * Drawer where the ADMIN sets the monthly ceiling. The amount is the whole ceiling, in US dollars
 * with up to four decimals, and travels as an exact string; the `reason` is mandatory. It only
 * emits the payload: the page performs the `PUT` and reports a failure through `submissionError`.
 */
@Component({
  selector: 'app-set-ceiling-drawer',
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
      [dismissable]="!sending()"
      side="right"
      size="sm"
      [title]="keys + '.title' | t"
      [subtitle]="keys + '.subtitle' | t"
      (closed)="closed.emit()"
    >
      <form
        class="ceiling-form"
        [attr.aria-label]="keys + '.title' | t"
        (submit)="$event.preventDefault(); submit()"
      >
        <generic-input
          [label]="keys + '.label' | t"
          [value]="amount()"
          [error]="amountError()"
          [placeholder]="keys + '.placeholder' | t"
          inputmode="decimal"
          (valueChange)="amount.set($event)"
          (keydown.enter)="submit()"
        />
        <p class="help">{{ keys + '.help' | t: { current: currentText() } }}</p>
        <generic-textarea
          [label]="keys + '.reasonLabel' | t"
          [value]="reason()"
          [required]="true"
          [showCount]="true"
          [maxLength]="reasonMaxLength"
          [error]="reasonError()"
          [placeholder]="keys + '.reasonPlaceholder' | t"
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
          {{ keys + '.cancel' | t }}
        </generic-button>
        <generic-button type="button" variant="primary" [disabled]="sending()" (click)="submit()">
          {{ sending() ? (keys + '.sending' | t) : (keys + '.save' | t) }}
        </generic-button>
      </div>
    </generic-drawer>
  `,
  styleUrl: './set-ceiling-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SetCeilingDrawerComponent {
  private readonly i18n = inject(I18nPort);

  readonly open = input(false);

  /** Ceiling in force, shown as a hint under the field. */
  readonly current = input('');

  /** Whether the request is in flight (the buttons disable while it runs). */
  readonly sending = input(false);

  /** Failure of the last submission, already translated. */
  readonly submissionError = input('');

  readonly closed = output<void>();

  /** The admin sent a valid ceiling and a reason. */
  readonly submitted = output<CeilingRequest>();

  protected readonly keys = KEYS;
  protected readonly reasonMaxLength = REASON_MAX_LENGTH;

  protected readonly amount = signal('');
  protected readonly reason = signal('');
  private readonly attempted = signal(false);

  protected readonly currentText = computed(() =>
    this.current() ? formatUsdRounded(this.current(), this.i18n.locale()) : '',
  );

  protected readonly amountError = computed(() => {
    const value = this.amount().trim();
    if (!value && !this.attempted()) {
      return '';
    }
    if (!isValidUsdAmount(value) || compareUsd(value, '0') <= 0) {
      return this.i18n.t(`${KEYS}.invalidAmount`);
    }
    if (compareUsd(value, MAX_CEILING_USD) > 0) {
      return this.i18n.t(`${KEYS}.maximumUsd`, {
        maximum: formatUsd(MAX_CEILING_USD, this.i18n.locale()),
      });
    }
    return '';
  });

  protected readonly reasonError = computed(() =>
    this.attempted() && this.reason().trim() === '' ? this.i18n.t(`${KEYS}.reasonRequired`) : '',
  );

  constructor() {
    // Reopening starts empty, so a leftover value is never sent by mistake.
    effect(() => {
      if (this.open()) {
        this.amount.set('');
        this.reason.set('');
        this.attempted.set(false);
      }
    });
  }

  protected submit(): void {
    this.attempted.set(true);
    if (this.sending() || this.amountError() || this.reason().trim() === '') {
      return;
    }
    this.submitted.emit({ ceilingUsd: this.amount().trim(), reason: this.reason().trim() });
  }
}
