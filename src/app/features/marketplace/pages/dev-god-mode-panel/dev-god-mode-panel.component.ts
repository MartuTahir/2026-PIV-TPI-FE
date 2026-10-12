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

import { I18nPort } from '../../../../core/i18n';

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
  imports: [GenericButton, GenericInput],
  template: `
    @if (enabled) {
      <aside class="god-mode" aria-label="Modo dios (solo desarrollo)">
        @if (open()) {
          <section class="panel">
            <header class="panel-header">
              <h2>Modo dios</h2>
              <generic-button variant="ghost" size="sm" (click)="open.set(false)">
                Cerrar
              </generic-button>
            </header>

            @if (notMock()) {
              <p class="error" role="alert">{{ notMockMessage }}</p>
            } @else {
              <p class="balance" aria-live="polite">
                Saldo:
                <strong>{{ balanceLabel() }}</strong>
              </p>

              <div class="row">
                <generic-button variant="green" size="sm" [disabled]="busy()" (click)="credit(100)">
                  +100
                </generic-button>
                <generic-button variant="green" size="sm" [disabled]="busy()" (click)="credit(500)">
                  +500
                </generic-button>
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="busy()"
                  (click)="balanceResource.reload()"
                >
                  Actualizar
                </generic-button>
              </div>

              <generic-input
                type="number"
                label="Monto"
                placeholder="Ej: 250"
                [value]="amount()"
                (valueChange)="amount.set($event)"
              />
              <div class="row">
                <generic-button
                  variant="cyan"
                  size="sm"
                  [disabled]="busy() || parsedAmount() === undefined"
                  (click)="creditCustom()"
                >
                  Sumar
                </generic-button>
                <generic-button
                  variant="gold"
                  size="sm"
                  [disabled]="busy() || parsedAmount() === undefined"
                  (click)="setCustom()"
                >
                  Fijar saldo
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
          Modo dios
        </generic-button>
      </aside>
    }
  `,
  styles: `
    .god-mode {
      position: fixed;
      right: 1rem;
      bottom: 1rem;
      z-index: 1000;
      display: grid;
      justify-items: end;
      gap: 0.5rem;
    }

    .panel {
      display: grid;
      gap: 0.75rem;
      width: 16rem;
      padding: 1rem;
      background: var(--tpi-surface);
      color: var(--tpi-text);
      border: 1px solid var(--tpi-border);
      border-radius: 6px;
      box-shadow: 0 8px 24px rgb(0 0 0 / 35%);
    }

    .panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }

    h2,
    p {
      margin: 0;
    }

    h2 {
      font-size: 1rem;
    }

    .row {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .error {
      color: var(--tpi-danger);
      font-size: 0.875rem;
    }
  `,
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
      : marketErrorMessage(this.i18n, error, 'No pudimos actualizar el saldo.');
  });

  protected readonly balanceLabel = computed(() => {
    const current = this.balance();
    if (!current) {
      return this.balanceResource.isLoading() ? 'Cargando…' : '—';
    }
    return current.unlimited || current.balance === null ? 'Ilimitado' : `${current.balance}`;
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
