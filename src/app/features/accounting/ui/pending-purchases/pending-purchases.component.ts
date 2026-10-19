import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericItemIcon, GenericSkeleton } from '@2026-p4-fe/ui';

import type { AccountingLoadError } from '../../data-access/accounting-error';
import type { PendingPurchase } from '../../data-access/accounting.models';
import { AccountingLoadErrorComponent } from '../accounting-load-error/accounting-load-error.component';
import { I18nPort, TPipe } from '../../../../core/i18n';

/**
 * Purchases in progress of the student in a course: the coins each Market order still
 * holds and when that reservation runs out. Those coins are not available until the
 * order finishes or the reservation expires. It loads and fails on its own, so the rest
 * of the wallet keeps working.
 */
@Component({
  selector: 'app-pending-purchases',
  imports: [TPipe, GenericItemIcon, GenericSkeleton, AccountingLoadErrorComponent],
  template: `
    <section class="purchases" aria-labelledby="pending-purchases-title">
      <header class="head">
        <h2 id="pending-purchases-title" class="title">
          {{ 'accounting.purchases.title' | t }}
        </h2>
        @if (purchases()?.length) {
          <span class="total">
            {{ 'accounting.purchases.total' | t: { amount: format(total()) } }}
          </span>
        }
      </header>

      <!-- Always mounted, so the first load is announced once without a spinner. -->
      <p class="tpi-sr-only" role="status">
        @if (firstLoad()) {
          {{ 'accounting.purchases.loading' | t }}
        }
      </p>
      @if (error(); as failure) {
        <app-accounting-load-error [error]="failure" (retry)="retry.emit()" />
      } @else if (purchases(); as list) {
        @if (list.length === 0) {
          <p class="muted">{{ 'accounting.purchases.empty' | t }}</p>
        } @else {
          <ul class="list">
            @for (purchase of list; track purchase.holdId) {
              <li class="row">
                <span class="icon" aria-hidden="true">
                  <generic-item-icon kind="coin" [size]="20" />
                </span>
                <div class="main">
                  <p class="name">{{ 'accounting.purchases.kinds.' + purchase.kind | t }}</p>
                  <p class="meta">
                    {{ 'accounting.purchases.expires' | t: { when: when(purchase) } }}
                  </p>
                </div>
                <p class="amount">
                  {{ 'accounting.purchases.coins' | t: { amount: format(purchase.amount) } }}
                </p>
              </li>
            }
          </ul>
          <p class="hint">{{ 'accounting.purchases.hint' | t }}</p>
        }
      } @else if (loading()) {
        <div class="loading" aria-busy="true">
          <generic-skeleton variant="text" [lines]="3" />
        </div>
      }
    </section>
  `,
  styleUrl: './pending-purchases.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PendingPurchasesComponent {
  /** Loading with nothing to show yet: the skeleton is up and the status says so. */
  protected readonly firstLoad = computed(
    () => this.loading() && !this.error() && !this.purchases(),
  );

  readonly purchases = input<PendingPurchase[] | undefined>(undefined);
  readonly loading = input(false);
  readonly error = input<AccountingLoadError | undefined>(undefined);
  readonly retry = output<void>();

  private readonly i18n = inject(I18nPort);
  private readonly number = computed(() => new Intl.NumberFormat(this.i18n.locale()));
  private readonly dateTime = computed(
    () =>
      new Intl.DateTimeFormat(this.i18n.locale(), {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
  );

  /** Coins reserved by every purchase in progress. */
  protected readonly total = computed(() =>
    (this.purchases() ?? []).reduce((sum, purchase) => sum + purchase.amount, 0),
  );

  protected format(value: number): string {
    return this.number().format(value);
  }

  protected when(purchase: PendingPurchase): string {
    return this.dateTime().format(purchase.expiresAt);
  }
}
