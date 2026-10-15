import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { GenericButton, GenericInput } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { MockBankBalance } from '../../data-access/dev-mock-bank.models';
import { DEV_GOD_MODE_ENABLED, DevMockBankService } from '../../data-access/dev-mock-bank.service';
import { marketErrorMessage, marketProblemOf } from '../../data-access/market-api-error';

/** Message shown when the dev endpoints do not exist (tpi-market not running with the mock Bank). */
export const NOT_MOCK_MESSAGE = 'El back no está en modo mock';

/**
 * Dev-only "Modo dios" panel: a corner FAB that opens a small panel to read and tweak
 * the student's balance in tpi-market's mock Bank (credit, set an exact amount).
 *
 * Container (it talks to `DevMockBankService`). Renders nothing, and never calls the
 * backend, unless `DEV_GOD_MODE_ENABLED` is true (non-production builds). The balance is
 * only requested once the panel is opened.
 */
@Component({
  selector: 'app-dev-god-mode-panel',
  standalone: true,
  imports: [GenericButton, GenericInput, TPipe],
  template: `
    @if (enabled) {
      <aside class="god-mode" [attr.aria-label]="'marketplace.devGodMode.region' | t">
        @if (open()) {
          <section class="panel">
            <header class="panel-header">
              <h2>{{ 'marketplace.devGodMode.title' | t }}</h2>
              <generic-button variant="ghost" size="sm" (click)="open.set(false)">
                {{ 'marketplace.devGodMode.close' | t }}
              </generic-button>
            </header>

            @if (notMock()) {
              <p class="error" role="alert">{{ notMockMessage }}</p>
            } @else {
              <p class="balance" aria-live="polite">
                {{ 'marketplace.devGodMode.balance' | t }}
                <strong>{{ balanceLabel() }}</strong>
              </p>

              <div class="row">
                <generic-button
                  variant="success"
                  size="sm"
                  [disabled]="busy()"
                  (click)="credit(100)"
                >
                  +100
                </generic-button>
                <generic-button
                  variant="success"
                  size="sm"
                  [disabled]="busy()"
                  (click)="credit(500)"
                >
                  +500
                </generic-button>
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="busy()"
                  (click)="balanceResource.reload()"
                >
                  {{ 'marketplace.devGodMode.refresh' | t }}
                </generic-button>
              </div>

              <generic-input
                type="number"
                [label]="'marketplace.devGodMode.amount' | t"
                [placeholder]="'marketplace.devGodMode.amountPlaceholder' | t"
                [value]="amount()"
                (valueChange)="amount.set($event)"
              />
              <div class="row">
                <generic-button
                  variant="primary"
                  size="sm"
                  [disabled]="busy() || parsedAmount() === undefined"
                  (click)="creditCustom()"
                >
                  {{ 'marketplace.devGodMode.credit' | t }}
                </generic-button>
                <generic-button
                  variant="gold"
                  size="sm"
                  [disabled]="busy() || parsedAmount() === undefined"
                  (click)="setCustom()"
                >
                  {{ 'marketplace.devGodMode.setBalance' | t }}
                </generic-button>
              </div>

              @if (errorMessage(); as message) {
                <p class="error" role="alert">{{ message }}</p>
              }
            }
          </section>
        }
        <generic-button
          class="fab"
          variant="gold"
          size="sm"
          [attr.aria-expanded]="open()"
          (click)="open.set(!open())"
        >
          {{ 'marketplace.devGodMode.title' | t }}
        </generic-button>
      </aside>
    }
  `,
  styleUrl: './dev-god-mode-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DevGodModePanelComponent {
  private readonly i18n = inject(I18nPort);
  private readonly bank = inject(DevMockBankService);
  private readonly destroyRef = inject(DestroyRef);

  /** Course whose balance is shown, bound from the `:courseId` route parameter. */
  readonly courseId = input<string>();

  protected readonly enabled = inject(DEV_GOD_MODE_ENABLED);
  protected readonly notMockMessage = NOT_MOCK_MESSAGE;

  protected readonly open = signal(false);
  protected readonly amount = signal('');
  protected readonly busy = signal(false);

  /** Error of the last credit / set action; cleared when a new action starts. */
  private readonly actionError = signal<unknown>(undefined);

  /** Only requests while the panel is enabled and open, so a closed panel costs nothing. */
  protected readonly balanceResource = this.bank.balance(() =>
    this.enabled && this.open() ? this.courseId() : undefined,
  );

  /** Last known balance: the read, or what the last credit / set answered. */
  protected readonly balance = linkedSignal<MockBankBalance | undefined>(() =>
    this.balanceResource.hasValue() ? this.balanceResource.value() : undefined,
  );

  private readonly error = computed(() => this.actionError() ?? this.balanceResource.error());

  protected readonly notMock = computed(() => marketProblemOf(this.error())?.status === 404);

  protected readonly errorMessage = computed(() => {
    const error = this.error();
    return error === undefined || error === null
      ? null
      : marketErrorMessage(this.i18n, error, this.i18n.t('marketplace.devGodMode.updateFailed'));
  });

  protected readonly balanceLabel = computed(() => {
    this.i18n.lang();
    const current = this.balance();
    if (!current) {
      return this.balanceResource.isLoading() ? this.i18n.t('marketplace.devGodMode.loading') : '—';
    }
    return current.unlimited || current.balance === null
      ? this.i18n.t('marketplace.devGodMode.unlimited')
      : `${current.balance}`;
  });

  /** The typed amount when it is a whole number >= 0; `undefined` otherwise. */
  protected readonly parsedAmount = computed(() => {
    const raw = this.amount().trim();
    const value = Number(raw);
    return raw !== '' && Number.isInteger(value) && value >= 0 ? value : undefined;
  });

  protected credit(amount: number): void {
    const courseId = this.courseId();
    if (courseId && amount > 0) {
      this.run(this.bank.credit(courseId, amount));
    }
  }

  protected creditCustom(): void {
    const amount = this.parsedAmount();
    if (amount !== undefined) {
      this.credit(amount);
    }
  }

  protected setCustom(): void {
    const courseId = this.courseId();
    const amount = this.parsedAmount();
    if (courseId && amount !== undefined) {
      this.run(this.bank.setBalance(courseId, amount));
    }
  }

  private run(request: Observable<MockBankBalance>): void {
    this.busy.set(true);
    this.actionError.set(undefined);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: balance => {
        this.balance.set(balance);
        this.busy.set(false);
      },
      error: (error: unknown) => {
        this.actionError.set(error);
        this.busy.set(false);
      },
    });
  }
}
