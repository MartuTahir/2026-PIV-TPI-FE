import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericTable,
  GenericTableAction,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { CredentialFunds, KeyFundsMovementKind } from '../../data-access/ai-consumption.models';
import { formatPercent, formatUsd, percentOf } from '../../data-access/decimal-usd';

/** "Agregar saldo" or "Corregir saldo" picked on one key. */
export interface KeyFundsRequest {
  readonly credential: CredentialFunds;
  readonly kind: KeyFundsMovementKind;
}

/**
 * The approximate balance of each global and course key, and what it spent in the period of the
 * page, one row per key, ordered by provider so the keys of an account sit together. Each row's
 * ⋮ menu (the table's own row actions) asks to top up or correct that key; the page opens the
 * form.
 */
@Component({
  selector: 'app-key-funds-table',
  imports: [GenericBadge, GenericTable, GenericTableCell, TPipe],
  template: `
    <generic-table
      [columns]="columns()"
      [rows]="rows()"
      [searchable]="false"
      [pageSize]="100"
      [caption]="'admin.aiConsumption.keys.tableCaption' | t"
      [emptyMessage]="'admin.aiConsumption.keys.empty' | t"
      [actionsHeader]="'admin.aiConsumption.keys.columns.actions' | t"
      actionsMode="menu"
      actionsLabelKey="displayName"
      [actions]="menuItems()"
      (actionClick)="onAction($event.row, $event.action)"
    >
      <ng-template genericTableCell="key" let-row>
        <div class="key-cell">
          <span class="key-name">{{ row['displayName'] }}</span>
          <span class="key-meta">
            {{ row['providerKey'] }}
            <generic-badge tone="neutral" size="sm">{{ row['scopeLabel'] }}</generic-badge>
          </span>
        </div>
      </ng-template>

      <ng-template genericTableCell="funded" let-row>
        <span class="amount-cell">{{ row['funded'] }}</span>
      </ng-template>

      <ng-template genericTableCell="consumed" let-row>
        <span class="amount-cell">{{ row['consumed'] }}</span>
      </ng-template>

      <ng-template genericTableCell="remaining" let-row>
        <span class="amount-cell remaining" [class.spent]="row['spent']">
          {{ row['remaining'] }}
        </span>
      </ng-template>

      <ng-template genericTableCell="consumedPct" let-row>
        <span class="amount-cell">{{ row['consumedPct'] }}</span>
      </ng-template>

      <ng-template genericTableCell="periodSpent" let-row>
        <span class="amount-cell">{{ row['periodSpent'] }}</span>
      </ng-template>

      <ng-template genericTableCell="lastMovement" let-row>
        @if (row['lastMovement']; as movement) {
          <span class="update-date">{{ movement }}</span>
        } @else {
          <span class="muted">{{ 'admin.aiConsumption.keys.notLoaded' | t }}</span>
        }
      </ng-template>
    </generic-table>
  `,
  styleUrl: './key-funds-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KeyFundsTableComponent {
  private readonly i18n = inject(I18nPort);

  readonly items = input.required<readonly CredentialFunds[]>();
  /** Whether whoever looks may load or correct the balances; otherwise the table only reads. */
  readonly editable = input(true);

  readonly loadRequest = output<KeyFundsRequest>();

  readonly menuItems = computed<GenericTableAction[]>(() => {
    this.i18n.lang();
    if (!this.editable()) {
      return [];
    }
    return [
      { id: 'TOP_UP', label: this.i18n.t('admin.aiConsumption.keys.topUp') },
      { id: 'SET', label: this.i18n.t('admin.aiConsumption.keys.correct') },
    ];
  });

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`admin.aiConsumption.keys.columns.${key}`);
    return [
      { key: 'key', header: header('key'), width: '24%' },
      { key: 'funded', header: header('funded'), align: 'right', width: '11%' },
      { key: 'consumed', header: header('consumed'), align: 'right', width: '11%' },
      { key: 'remaining', header: header('remaining'), align: 'right', width: '11%' },
      { key: 'consumedPct', header: header('consumedPct'), align: 'right', width: '9%' },
      { key: 'periodSpent', header: header('periodSpent'), align: 'right', width: '11%' },
      { key: 'lastMovement', header: header('lastMovement'), width: '16%' },
    ];
  });

  /** Ordered by provider and then by name; every amount formatted once for the locale. */
  readonly rows = computed<GenericTableRow[]>(() => {
    const locale = this.i18n.locale();
    return [...this.items()]
      .sort(
        (a, b) =>
          a.providerKey.localeCompare(b.providerKey) || a.displayName.localeCompare(b.displayName),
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
        periodSpent: formatUsd(item.periodSpentUsd ?? '0', locale),
        lastMovement: item.lastMovement ? this.movementText(item, locale) : null,
      }));
  });

  /**
   * An entry of a row's ⋮ menu.
   *
   * @param row the key's row
   * @param action the picked entry
   */
  onAction(row: GenericTableRow, action: GenericTableAction): void {
    this.pick(String(row['id']), action.id);
  }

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
      date: new Date(movement.at).toLocaleString(locale, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    });
  }
}
