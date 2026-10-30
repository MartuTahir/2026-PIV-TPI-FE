import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';

import { GenericIcon, GenericItemIcon, GenericButton, GenericInput } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { formatCoinAmount } from '../../data-access/coin-amount.format';
import { GoalStudentView } from '../../data-access/course-goals-student.models';
import {
  clampContribution,
  contributionAmountError,
  contributionBlockReason,
  contributionCap,
  fixedContribution,
  minimumApplies,
} from '../../data-access/goal-contribution-rules';

const CONTRIBUTE = 'marketplace.goals.student.contribute';

/**
 * Contribution field of a collective goal (US-9481, Taiga #9568). In free mode it clamps what
 * the student types to `min(remaining allowance, missing)` (D6) and checks the first-contribution
 * minimum (D14); in fixed mode it shows the quota, or what is missing (D8). It never sends
 * anything: it only asks to contribute, and the page opens the mandatory confirmation (D7).
 */
@Component({
  selector: 'app-goal-contribution-form',
  imports: [GenericIcon, GenericItemIcon, GenericButton, GenericInput, TPipe],
  template: `
    @if (blockReason(); as reason) {
      <p class="blocked">
        <generic-icon name="lock" [size]="16" />
        {{
          'marketplace.goals.student.contribute.blocked.' + reason
            | t: { available: availableText() }
        }}
      </p>
    } @else {
      <form
        class="contribution"
        [class.with-field]="goal().contributionMode === 'FREE'"
        novalidate
        (submit)="onSubmit($event)"
      >
        @if (goal().contributionMode === 'FREE') {
          <generic-input
            class="amount"
            type="number"
            inputmode="numeric"
            [label]="'marketplace.goals.student.contribute.amountLabel' | t"
            [required]="true"
            [min]="1"
            [max]="cap()"
            [step]="1"
            [value]="raw()"
            [hint]="hint()"
            [error]="errorText()"
            [disabled]="busy()"
            (valueChange)="onTyped($event)"
          />
        } @else if (fixed(); as quota) {
          <p class="fixed-amount">
            <generic-item-icon kind="coin" [size]="16" aria-hidden="true" />
            {{
              (quota.isRemainder
                ? 'marketplace.goals.student.contribute.fixedRemainder'
                : 'marketplace.goals.student.contribute.fixed'
              ) | t: { amount: coins(quota.amount) }
            }}
          </p>
        }
        <div class="submit">
          <generic-button type="submit" variant="primary" [disabled]="busy()">
            <generic-item-icon kind="coin" [size]="16" aria-hidden="true" />
            {{ submitLabel() }}
          </generic-button>
        </div>
      </form>
    }
  `,
  styleUrl: './goal-contribution-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalContributionFormComponent {
  private readonly i18n = inject(I18nPort);
  private readonly document = inject(DOCUMENT);

  readonly goal = input.required<GoalStudentView>();
  /** True while a contribution is being sent: the action stays disabled (no double contribution). */
  readonly busy = input(false);
  /** Coins the student has available; `null` or `undefined` while unknown, which adds no cap. */
  readonly available = input<number | null | undefined>();
  /** Amount the student asked to contribute; the page must confirm it before sending (D7). */
  readonly contributeRequested = output<number>();

  private readonly amountInput = viewChild(GenericInput);

  /** Text of the free-mode field; it starts empty for every goal. */
  readonly raw = linkedSignal<number, string>({
    source: () => this.goal().goalId,
    computation: () => '',
  });
  /** The amount the last value was lowered to, to tell the student why it changed. */
  private readonly clampedTo = linkedSignal<string, number | null>({
    source: () =>
      `${this.goal().goalId}:${this.goal().myContribution.remainingAllowance}:${this.available()}`,
    computation: () => null,
  });
  /** Errors show up after the first submit, not while the student is still typing. */
  private readonly submitted = linkedSignal<number, boolean>({
    source: () => this.goal().goalId,
    computation: () => false,
  });

  readonly cap = computed(() => contributionCap(this.goal(), this.available()));
  /** The quota is never cut down to the balance: a balance that falls short blocks instead. */
  readonly fixed = computed(() => fixedContribution(this.goal()));
  /** The balance for the blocking message, in whole coins. */
  readonly availableText = computed(() =>
    this.coins(Math.max(0, Math.floor(this.available() ?? 0))),
  );
  readonly blockReason = computed(() => {
    const reason = contributionBlockReason(this.goal(), this.available());
    // A closed goal already explains itself in the page callout.
    return reason === 'notOpen' ? null : reason;
  });

  /** Whole coins that would be contributed, or `null` while there is no valid amount. */
  readonly amount = computed<number | null>(() =>
    this.goal().contributionMode === 'FIXED'
      ? (this.fixed()?.amount ?? null)
      : clampContribution(this.raw(), this.goal(), this.available()).amount,
  );

  private readonly error = computed(() =>
    this.goal().contributionMode === 'FREE'
      ? contributionAmountError(this.amount(), this.goal())
      : null,
  );

  readonly errorText = computed(() => {
    this.i18n.lang();
    const error = this.error();
    if (!this.submitted() || !error) return '';
    return this.i18n.t(`${CONTRIBUTE}.errors.${error}`, {
      min: this.coins(this.goal().minContribution ?? 0),
    });
  });

  /** A coin amount grouped by thousands in the active language ("10.000"). */
  coins(amount: number): string {
    return formatCoinAmount(this.i18n, amount);
  }

  readonly hint = computed(() => {
    this.i18n.lang();
    const clamped = this.clampedTo();
    if (clamped !== null)
      return this.i18n.t(`${CONTRIBUTE}.clamped`, { amount: this.coins(clamped) });
    const cap = this.coins(this.cap());
    return minimumApplies(this.goal())
      ? this.i18n.t(`${CONTRIBUTE}.amountHintMinimum`, {
          min: this.coins(this.goal().minContribution ?? 0),
          cap,
        })
      : this.i18n.t(`${CONTRIBUTE}.amountHint`, { cap });
  });

  readonly submitLabel = computed(() => {
    this.i18n.lang();
    if (this.busy()) return this.i18n.t(`${CONTRIBUTE}.submitting`);
    const amount = this.error() ? null : this.amount();
    return amount
      ? this.i18n.t(`${CONTRIBUTE}.submitAmount`, { amount: this.coins(amount) })
      : this.i18n.t(`${CONTRIBUTE}.submit`);
  });

  /** Clamps what the student typed and writes the clamped value back into the field. */
  onTyped(value: string): void {
    const result = clampContribution(value, this.goal(), this.available());
    if (result.clamped && result.amount !== null) {
      const text = String(result.amount);
      this.raw.set(text);
      // The field keeps its own value: rewrite it so the student sees the real amount.
      this.amountInput()?.value.set(text);
      this.clampedTo.set(result.amount);
      return;
    }
    this.raw.set(value);
    this.clampedTo.set(null);
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    if (this.busy() || this.blockReason()) return;
    this.submitted.set(true);
    const amount = this.amount();
    if (this.error() || amount === null) {
      this.focusAmount();
      return;
    }
    this.contributeRequested.emit(amount);
  }

  /** Moves the focus to the amount field, e.g. when the form comes back after a status. */
  focusAmount(): void {
    const id = this.amountInput()?.inputId;
    if (id) this.document.getElementById(id)?.focus();
  }

  /** Clears the draft after a contribution status that is not an error. */
  clearAmount(): void {
    this.raw.set('');
    this.amountInput()?.value.set('');
    this.submitted.set(false);
    this.clampedTo.set(null);
  }
}
