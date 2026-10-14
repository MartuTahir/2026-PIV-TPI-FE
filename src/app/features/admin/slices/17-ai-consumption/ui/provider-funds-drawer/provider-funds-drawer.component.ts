import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  model,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericDrawer,
  GenericInput,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { ToastService } from '../../../../../../core/services/toast.service';
import {
  ConsumptionProblem,
  describeConsumptionError,
  toConsumptionProblem,
} from '../../data-access/consumption-error';
import { formatUsd, isValidUsdAmount, sameUsdAmount } from '../../data-access/decimal-usd';
import { IdempotencyKeyTracker } from '../../data-access/idempotency-key';
import { ProviderConsumption, ProviderFundsRequest } from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';

/**
 * Slide-out drawer on the right side for setting an AI provider's total accumulated funded balance.
 * Implements client-side validations, idempotency tracking on retry, error mapping,
 * and accessible announcements upon save.
 */
@Component({
  selector: 'app-provider-funds-drawer',
  standalone: true,
  imports: [
    GenericDrawer,
    GenericInput,
    GenericTextarea,
    GenericButton,
    GenericCallout,
    OverlayFocusDirective,
    TPipe,
  ],
  template: `
    <generic-drawer
      [open]="open()"
      (openChange)="onOpenChange($event)"
      side="right"
      size="md"
      [title]="drawerTitle()"
      [subtitle]="'admin.aiConsumption.drawer.subtitle' | t"
      [closeLabel]="'admin.aiConsumption.drawer.close' | t"
    >
      @if (provider(); as p) {
        <div
          class="current-summary"
          role="region"
          [attr.aria-label]="'admin.aiConsumption.drawer.currentSummaryTitle' | t"
        >
          <p class="summary-line">
            {{
              'admin.aiConsumption.drawer.currentFunded' | t: { amount: formatAmount(p.fundedUsd) }
            }}
          </p>
          <p class="summary-line">
            {{
              'admin.aiConsumption.drawer.currentConsumed'
                | t: { amount: formatAmount(p.consumedUsd) }
            }}
          </p>
          <p class="summary-line">
            {{
              'admin.aiConsumption.drawer.currentRemaining'
                | t: { amount: formatAmount(p.remainingUsd) }
            }}
          </p>
        </div>

        <form class="funds-form" (submit)="$event.preventDefault(); submit()">
          @if (generalError()) {
            <generic-callout tone="danger" [title]="errorTitle()">
              <p>{{ generalError() }}</p>
              @if (retryAfterSeconds(); as seconds) {
                <p class="retry-hint">
                  {{ 'admin.aiConsumption.state.retryAfter' | t: { seconds } }}
                </p>
              }
              <div class="callout-actions">
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="isSubmitting() || retryLocked()"
                  (click)="submit()"
                >
                  {{ 'admin.aiConsumption.drawer.retry' | t }}
                </generic-button>
              </div>
            </generic-callout>
          }

          <div class="form-field">
            <generic-input
              [label]="'admin.aiConsumption.drawer.amountLabel' | t"
              [hint]="'admin.aiConsumption.drawer.amountHint' | t"
              [placeholder]="'admin.aiConsumption.drawer.amountPlaceholder' | t"
              [required]="true"
              inputmode="decimal"
              [(value)]="amount"
              [error]="amountError()"
              [disabled]="isSubmitting()"
            />
          </div>

          <div class="form-field">
            <generic-textarea
              [label]="'admin.aiConsumption.drawer.reasonLabel' | t"
              [hint]="'admin.aiConsumption.drawer.reasonHint' | t"
              [placeholder]="'admin.aiConsumption.drawer.reasonPlaceholder' | t"
              [required]="true"
              [showCount]="true"
              [maxLength]="500"
              [rows]="4"
              [(value)]="reason"
              [error]="reasonError()"
              [disabled]="isSubmitting()"
            />
          </div>
        </form>
      }

      @if (provider()) {
        <div footer class="drawer-actions">
          <generic-button variant="ghost" [disabled]="isSubmitting()" (click)="close()">
            {{ 'admin.aiConsumption.drawer.cancel' | t }}
          </generic-button>
          <generic-button
            variant="primary"
            [disabled]="isSubmitting() || retryLocked()"
            (click)="submit()"
          >
            {{
              isSubmitting()
                ? ('admin.aiConsumption.drawer.submitting' | t)
                : ('admin.aiConsumption.drawer.submit' | t)
            }}
          </generic-button>
        </div>
      }
    </generic-drawer>
  `,
  styles: `
    .current-summary {
      padding: 0.75rem;
      margin-bottom: 1rem;
      background: var(--tpi-surface-alt);
      border: 1px solid var(--tpi-border);
      border-radius: 0.375rem;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .summary-line {
      margin: 0;
      font-size: 0.875rem;
      color: var(--tpi-text-secondary);
    }

    .funds-form {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      padding: 0.5rem 0;
    }

    .form-field {
      display: flex;
      flex-direction: column;
    }

    .retry-hint {
      margin-top: 0.25rem;
      font-size: 0.875rem;
    }

    .callout-actions {
      margin-top: 0.5rem;
    }

    .drawer-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.5rem;
      width: 100%;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProviderFundsDrawerComponent {
  private readonly aiService = inject(AiConsumptionService);
  private readonly toastService = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.destroyRef.onDestroy(() => this.clearRetryTimer());
  }

  readonly open = model<boolean>(false);
  readonly provider = model<ProviderConsumption | null>(null);

  readonly fundsUpdated = output<ProviderConsumption>();
  readonly closed = output<void>();

  readonly amount = signal<string>('');
  readonly reason = signal<string>('');
  readonly isSubmitting = signal<boolean>(false);

  readonly amountError = signal<string>('');
  readonly reasonError = signal<string>('');
  readonly errorTitle = signal<string>('');
  readonly generalError = signal<string>('');
  readonly retryAfterSeconds = signal<number | null>(null);
  readonly retryLocked = signal<boolean>(false);

  private readonly idempotencyTracker = new IdempotencyKeyTracker();
  private lastProviderKey: string | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Opens the drawer for a specific provider, cleanly resetting the form state.
   */
  openFor(targetProvider: ProviderConsumption): void {
    if (this.lastProviderKey !== targetProvider.providerKey) {
      this.lastProviderKey = targetProvider.providerKey;
      this.idempotencyTracker.reset();
    }
    this.provider.set(targetProvider);
    this.amount.set(targetProvider.fundedUsd ?? '');
    this.reason.set('');
    this.clearErrors();
    this.open.set(true);
  }

  /**
   * True when the amount is the total the provider already has, however it is written ("500" and
   * "500.0000" alike): saving it would leave an audit record with no change. The save button stays
   * enabled, so the field says why instead of a button that is disabled without a reason.
   */
  readonly isAmountUnchanged = computed<boolean>(() =>
    sameUsdAmount(this.amount(), this.provider()?.fundedUsd ?? ''),
  );

  protected readonly drawerTitle = computed<string>(() => {
    this.i18n.lang();
    const p = this.provider();
    const name = p ? p.displayName : '';
    return this.i18n.t('admin.aiConsumption.drawer.title', { provider: name });
  });

  protected formatAmount(amount: string): string {
    return formatUsd(amount, this.i18n.locale());
  }

  onOpenChange(isOpen: boolean): void {
    this.open.set(isOpen);
    if (!isOpen) {
      this.clearRetryTimer();
      this.closed.emit();
    }
  }

  close(): void {
    this.open.set(false);
    this.clearRetryTimer();
    this.closed.emit();
  }

  submit(): void {
    if (this.isSubmitting() || this.retryLocked()) {
      return;
    }

    this.clearErrors();
    const targetProvider = this.provider();
    if (!targetProvider) {
      return;
    }

    const rawAmount = this.amount().trim();
    const rawReason = this.reason().trim();
    let hasValidationError = false;

    if (!rawAmount) {
      this.amountError.set(this.i18n.t('admin.aiConsumption.drawer.errors.amountRequired'));
      hasValidationError = true;
    } else if (!isValidUsdAmount(rawAmount)) {
      this.amountError.set(this.i18n.t('admin.aiConsumption.drawer.errors.amountInvalid'));
      hasValidationError = true;
    } else if (sameUsdAmount(rawAmount, targetProvider.fundedUsd ?? '')) {
      this.amountError.set(this.i18n.t('admin.aiConsumption.drawer.errors.amountUnchanged'));
      hasValidationError = true;
    }

    if (!rawReason) {
      this.reasonError.set(this.i18n.t('admin.aiConsumption.drawer.errors.reasonRequired'));
      hasValidationError = true;
    } else if (rawReason.length > 500) {
      this.reasonError.set(this.i18n.t('admin.aiConsumption.drawer.errors.reasonTooLong'));
      hasValidationError = true;
    }

    if (hasValidationError) {
      return;
    }

    const payload: ProviderFundsRequest = {
      amountUsd: rawAmount,
      reason: rawReason,
    };

    const idempotencyKey = this.idempotencyTracker.keyFor(payload);
    this.isSubmitting.set(true);

    this.aiService
      .updateProviderFunds(targetProvider.providerKey, payload, idempotencyKey)
      .subscribe({
        next: updated => {
          this.isSubmitting.set(false);
          this.idempotencyTracker.reset();
          this.toastService.success(
            this.i18n.t('admin.aiConsumption.drawer.successToast', {
              provider: targetProvider.displayName,
            }),
          );
          this.fundsUpdated.emit(updated);
          this.close();
        },
        error: (err: unknown) => {
          this.isSubmitting.set(false);
          this.handleError(err);
        },
      });
  }

  private handleError(err: unknown): void {
    const problem: ConsumptionProblem = toConsumptionProblem(err);
    const locale = this.i18n.locale();
    const described = describeConsumptionError(problem, amount => formatUsd(amount, locale));

    this.errorTitle.set(this.i18n.t(described.titleKey));

    if (problem.code === 'invalid_amount') {
      const msg = this.i18n.t(described.messageKey, described.params);
      this.amountError.set(msg);
      this.generalError.set('');
    } else if (problem.code === 'invalid_parameter') {
      const msg = this.i18n.t(described.messageKey, described.params);
      this.generalError.set(msg);
    } else {
      this.generalError.set(this.i18n.t(described.messageKey, described.params));
    }

    const retrySec = problem.retryAfterSeconds;
    this.retryAfterSeconds.set(retrySec);
    if (retrySec && retrySec > 0) {
      this.retryLocked.set(true);
      this.clearRetryTimer();
      this.retryTimer = setTimeout(() => {
        this.retryLocked.set(false);
        this.retryAfterSeconds.set(null);
      }, retrySec * 1000);
    }
  }

  private clearErrors(): void {
    this.amountError.set('');
    this.reasonError.set('');
    this.errorTitle.set('');
    this.generalError.set('');
    this.retryAfterSeconds.set(null);
    this.retryLocked.set(false);
    this.clearRetryTimer();
  }

  private clearRetryTimer(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }
}
