import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericEmptyState,
  GenericIcon,
  GenericInput,
  GenericSelect,
  GenericSpinner,
} from '@2026-p4-fe/ui';
import type { GenericSelectOption } from '@2026-p4-fe/ui';

import {
  MOVEMENT_PERIODS,
  filterMovements,
  groupMovementsByDay,
  summarizeMovements,
} from '../../data-access/accounting-movements';
import type {
  MovementResourceFilter,
  WalletMovement,
} from '../../data-access/accounting-movements';

const NUMBER = new Intl.NumberFormat('es-AR');
const TIME = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' });

const RESOURCE_OPTIONS: GenericSelectOption[] = [
  { value: 'all', label: 'Todos' },
  { value: 'coins', label: 'Monedas' },
  { value: 'lives', label: 'Vidas' },
];

const PERIOD_OPTIONS: GenericSelectOption[] = MOVEMENT_PERIODS.map(({ value, label }) => ({
  value,
  label,
}));

/**
 * Wallet movements of one course: filters (resource, name, period), the totals
 * of the whole period and the filtered movements grouped by day. The resource and period
 * are models so the page can drive them (shortcuts of the stats strip, fetch window).
 */
@Component({
  selector: 'app-wallet-movements',
  imports: [
    GenericButton,
    GenericEmptyState,
    GenericIcon,
    GenericInput,
    GenericSelect,
    GenericSpinner,
  ],
  template: `
    <section class="panel" aria-labelledby="wallet-movements-title">
      <h2 id="wallet-movements-title" class="title">Movimientos</h2>

      <div class="filters">
        <generic-select
          label="Recurso"
          [options]="resourceOptions"
          [value]="resource()"
          (valueChange)="onResourceChange($event)"
        />
        <generic-input
          label="Desafío o clase"
          placeholder="Buscá por nombre"
          [value]="query()"
          (valueChange)="query.set($event)"
        />
        <generic-select
          label="Período"
          [options]="periodOptions"
          [value]="period()"
          (valueChange)="period.set($event)"
        />
      </div>

      @if (!loading() && !error()) {
        <p class="summary" aria-live="polite">
          En este período:
          <b class="up">+{{ format(totals().coinsGained) }}</b>
          /
          <b class="down">−{{ format(spentCoins()) }}</b>
          monedas ·
          <b [class]="totals().livesNet < 0 ? 'down' : 'up'">{{ signed(totals().livesNet) }}</b>
          {{ livesUnit() }}
        </p>
        @if (truncatedAt(); as limit) {
          <p class="notice" role="note">
            Mostramos solo los {{ limit }} movimientos más recientes de cada tipo, así que los
            totales y la lista pueden estar incompletos. Elegí un período más corto para ver el
            detalle.
          </p>
        }
      }

      <div class="body" aria-live="polite">
        @if (loading()) {
          <div class="state" aria-busy="true">
            <generic-spinner label="Cargando movimientos..." />
          </div>
        } @else if (error()) {
          <generic-empty-state
            title="No pudimos cargar tus movimientos"
            description="Volvé a intentarlo en unos segundos."
          >
            <generic-button action variant="ghost" size="sm" (click)="retry.emit()">
              Reintentar
            </generic-button>
          </generic-empty-state>
        } @else if (groups().length === 0) {
          <generic-empty-state
            title="Sin movimientos"
            description="No hay movimientos con estos filtros en el período elegido."
          />
        } @else {
          @for (group of groups(); track group.key) {
            <h3 class="day">{{ group.label }}</h3>
            <ul class="list">
              @for (movement of group.movements; track movement.id) {
                <li class="row">
                  <span class="icon" aria-hidden="true">
                    <generic-icon
                      [name]="movement.resource === 'lives' ? 'heart' : 'coin'"
                      [size]="20"
                    />
                  </span>
                  <div class="main">
                    <p class="name">{{ movement.title }}</p>
                    <p class="meta">{{ time(movement) }} · {{ movement.kindLabel }}</p>
                  </div>
                  <p
                    class="amount"
                    [class.down]="movement.amount < 0"
                    [class.up]="movement.amount > 0"
                  >
                    {{ signed(movement.amount) }}
                    {{ unit(movement) }}
                  </p>
                </li>
              }
            </ul>
          }
        }
      </div>
    </section>
  `,
  styleUrl: './wallet-movements.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WalletMovementsComponent {
  /** Movements of the selected period, newest first. */
  readonly movements = input.required<readonly WalletMovement[]>();
  readonly loading = input(false);
  readonly error = input(false);
  /** Movements the page asked per ledger when it left some out, so the list says it is partial. */
  readonly truncatedAt = input<number | null>(null);

  readonly resource = model<MovementResourceFilter>('all');
  /** Months back, one of `MOVEMENT_PERIODS`. */
  readonly period = model('3');

  /** Emitted when "Reintentar" of the error state is pressed. */
  readonly retry = output<void>();

  protected readonly query = signal('');
  protected readonly resourceOptions = RESOURCE_OPTIONS;
  protected readonly periodOptions = PERIOD_OPTIONS;

  private readonly filtered = computed(() =>
    filterMovements(this.movements(), this.resource(), this.query()),
  );
  /** The whole period, whatever the filters: the label says "En este período". */
  protected readonly totals = computed(() => summarizeMovements(this.movements()));
  protected readonly spentCoins = computed(() => Math.abs(this.totals().coinsSpent));
  protected readonly livesUnit = computed(() =>
    Math.abs(this.totals().livesNet) === 1 ? 'vida' : 'vidas',
  );
  protected readonly groups = computed(() => groupMovementsByDay(this.filtered()));

  protected onResourceChange(value: string): void {
    if (value === 'all' || value === 'coins' || value === 'lives') {
      this.resource.set(value);
    }
  }

  protected format(value: number): string {
    return NUMBER.format(value);
  }

  protected signed(value: number): string {
    if (value === 0) {
      return '0';
    }
    return `${value > 0 ? '+' : '−'}${NUMBER.format(Math.abs(value))}`;
  }

  protected time(movement: WalletMovement): string {
    return TIME.format(movement.occurredAt);
  }

  protected unit(movement: WalletMovement): string {
    if (movement.resource === 'lives') {
      return Math.abs(movement.amount) === 1 ? 'vida' : 'vidas';
    }
    return Math.abs(movement.amount) === 1 ? 'moneda' : 'monedas';
  }
}
