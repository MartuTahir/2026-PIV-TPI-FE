import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericBadge, GenericDropdown, GenericMenuItem } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { RegionalFormatService } from '../../../../../../core/format';
import { CredentialFunds, KeyFundsMovementKind } from '../../data-access/ai-consumption.models';
import { formatPercent, formatUsd, percentOf } from '../../data-access/decimal-usd';
import { SortDirection, SortHeaderComponent } from '../sort-header/sort-header.component';

/** The columns that order the keys; `key` (provider, then name) is how they come. */
type KeySortField = 'key' | 'funded' | 'consumed' | 'remaining' | 'periodSpent' | 'lastMovement';

/** "Agregar saldo" or "Corregir saldo" picked on one key. */
export interface KeyFundsRequest {
  readonly credential: CredentialFunds;
  readonly kind: KeyFundsMovementKind;
}

/** A key of the table, every amount already formatted once for the locale. */
export interface KeyFundsRow {
  readonly id: string;
  readonly displayName: string;
  readonly providerKey: string;
  readonly scopeLabel: string;
  readonly funded: string;
  readonly consumed: string;
  readonly remaining: string;
  readonly spent: boolean;
  readonly consumedPct: string;
  readonly consumedPercent: number | null;
  readonly periodSpent: string;
  readonly lastMovement: string | null;
}

/**
 * The approximate balance of each global and course key, and what it spent in the period of the
 * page, one row per key, ordered by provider so the keys of an account sit together. It looks like
 * the provider table above it. Each row's ⋮ menu asks to top up or correct that key; the page
 * opens the form.
 */
@Component({
  selector: 'app-key-funds-table',
  imports: [GenericBadge, GenericDropdown, SortHeaderComponent, TPipe],
  template: `
    <div class="balance">
      <div
        class="balance-inner"
        role="table"
        [attr.aria-label]="'admin.aiConsumption.keys.tableCaption' | t"
      >
        <div class="row head" role="row">
          <app-sort-header
            [label]="'admin.aiConsumption.keys.columns.key' | t"
            [direction]="directionOf('key')"
            (sorted)="sortBy('key')"
          />
          <app-sort-header
            class="num"
            [label]="'admin.aiConsumption.keys.columns.funded' | t"
            [direction]="directionOf('funded')"
            (sorted)="sortBy('funded')"
          />
          <app-sort-header
            class="num"
            [label]="'admin.aiConsumption.keys.columns.consumed' | t"
            [direction]="directionOf('consumed')"
            (sorted)="sortBy('consumed')"
          />
          <app-sort-header
            class="num"
            [label]="'admin.aiConsumption.keys.columns.remaining' | t"
            [direction]="directionOf('remaining')"
            (sorted)="sortBy('remaining')"
          />
          <app-sort-header
            class="num"
            [label]="'admin.aiConsumption.keys.columns.periodSpent' | t"
            [direction]="directionOf('periodSpent')"
            (sorted)="sortBy('periodSpent')"
          />
          <app-sort-header
            class="end"
            [label]="'admin.aiConsumption.keys.columns.lastMovement' | t"
            [direction]="directionOf('lastMovement')"
            (sorted)="sortBy('lastMovement')"
          />
          <span role="columnheader">
            <span class="tpi-sr-only">{{ 'admin.aiConsumption.keys.columns.actions' | t }}</span>
          </span>
        </div>

        @for (row of rows(); track row.id) {
          <div class="row" role="row">
            <span class="name" role="cell">
              <span class="name-main">{{ row.displayName }}</span>
              <span class="name-sub">
                <span class="mono">{{ row.providerKey }}</span>
                <generic-badge tone="neutral" size="sm">{{ row.scopeLabel }}</generic-badge>
              </span>
            </span>
            <span class="num" role="cell">{{ row.funded }}</span>
            <span class="num" role="cell">{{ row.consumed }}</span>
            <span class="left" role="cell">
              <span class="amount" [class.spent]="row.spent">{{ row.remaining }}</span>
              <span class="meter">
                <span class="bar" aria-hidden="true">
                  <span class="fill" [style.inline-size.%]="row.consumedPercent ?? 0"></span>
                </span>
                {{ row.consumedPct }}
              </span>
            </span>
            <span class="num" role="cell">{{ row.periodSpent }}</span>
            <span class="small end" role="cell">
              {{ row.lastMovement ?? ('admin.aiConsumption.keys.notLoaded' | t) }}
            </span>
            <span class="actions" role="cell">
              @if (menuItems().length > 0) {
                <generic-dropdown
                  align="right"
                  iconOnly
                  [label]="'admin.aiConsumption.keys.actions' | t: { name: row.displayName }"
                  [items]="menuItems()"
                  (itemSelect)="pick(row.id, $event.id)"
                />
              }
            </span>
          </div>
        } @empty {
          <p class="empty">{{ 'admin.aiConsumption.keys.empty' | t }}</p>
        }
      </div>
    </div>
  `,
  styleUrls: ['../balance-rows.css', './key-funds-table.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KeyFundsTableComponent {
  private readonly format = inject(RegionalFormatService);
  private readonly i18n = inject(I18nPort);

  readonly items = input.required<readonly CredentialFunds[]>();
  /** Whether whoever looks may load or correct the balances; otherwise the table only reads. */
  readonly editable = input(true);

  readonly loadRequest = output<KeyFundsRequest>();

  private readonly order = signal<{ field: KeySortField; direction: SortDirection }>({
    field: 'key',
    direction: 'asc',
  });

  protected directionOf(field: KeySortField): SortDirection | null {
    return this.order().field === field ? this.order().direction : null;
  }

  /** A click on a title: ascending first, descending when it is already the ordering one. */
  protected sortBy(field: KeySortField): void {
    const { field: current, direction } = this.order();
    this.order.set({
      field,
      direction: current === field && direction === 'asc' ? 'desc' : 'asc',
    });
  }

  readonly menuItems = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    if (!this.editable()) {
      return [];
    }
    return [
      { id: 'TOP_UP', label: this.i18n.t('admin.aiConsumption.keys.topUp') },
      { id: 'SET', label: this.i18n.t('admin.aiConsumption.keys.correct') },
    ];
  });

  /** Ordered by provider and then by name; every amount formatted once for the locale. */
  readonly rows = computed<KeyFundsRow[]>(() => {
    const locale = this.i18n.locale();
    const { field, direction } = this.order();
    const factor = direction === 'asc' ? 1 : -1;
    const byProvider = (a: CredentialFunds, b: CredentialFunds): number =>
      a.providerKey.localeCompare(b.providerKey) || a.displayName.localeCompare(b.displayName);
    const value = (item: CredentialFunds): number => {
      switch (field) {
        case 'funded':
          return Number(item.fundedUsd) || 0;
        case 'consumed':
          return Number(item.consumedUsd) || 0;
        case 'remaining':
          return Number(item.remainingUsd) || 0;
        case 'periodSpent':
          return Number(item.periodSpentUsd) || 0;
        case 'lastMovement':
          return item.lastMovement ? new Date(item.lastMovement.at).getTime() || 0 : 0;
        default:
          return 0;
      }
    };
    return [...this.items()]
      .sort((a, b) =>
        field === 'key'
          ? byProvider(a, b) * factor
          : (value(a) - value(b)) * factor || byProvider(a, b),
      )
      .map(item => ({
        id: item.credentialId,
        displayName: item.displayName,
        providerKey: item.providerKey,
        scopeLabel: this.i18n.t(`admin.aiConsumption.keys.scope.${item.scope}`),
        funded: formatUsd(item.fundedUsd, locale),
        consumed: formatUsd(item.consumedUsd, locale),
        remaining: formatUsd(item.remainingUsd, locale),
        spent: Number(item.remainingUsd) < 0,
        consumedPct: formatPercent(percentOf(item.consumedUsd, item.fundedUsd), locale),
        consumedPercent: percentOf(item.consumedUsd, item.fundedUsd),
        periodSpent: formatUsd(item.periodSpentUsd ?? '0', locale),
        lastMovement: item.lastMovement ? this.movementText(item, locale) : null,
      }));
  });

  /**
   * @param credentialId the row's key
   * @param kind the picked entry: `TOP_UP` or `SET`
   */
  pick(credentialId: string, kind: string): void {
    const credential = this.items().find(item => item.credentialId === credentialId);
    if (credential && (kind === 'TOP_UP' || kind === 'SET')) {
      this.loadRequest.emit({ credential, kind });
    }
  }

  /** "Recarga de US$ 10 · 1 oct 2026, 10:00". */
  private movementText(item: CredentialFunds, locale: string): string {
    const movement = item.lastMovement!;
    return this.i18n.t(`admin.aiConsumption.keys.movement.${movement.kind}`, {
      amount: formatUsd(movement.amountUsd, locale),
      date: this.format.dateTime(movement.at),
    });
  }
}
