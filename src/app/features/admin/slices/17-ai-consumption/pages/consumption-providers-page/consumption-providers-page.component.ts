import { ChangeDetectionStrategy, Component, computed, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { formatPercent, formatUsd, percentOf } from '../../data-access/decimal-usd';
import { ConsumptionProblem, toConsumptionProblem } from '../../data-access/consumption-error';
import { ProviderConsumption } from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import { ConsumptionStateComponent } from '../../ui/consumption-state/consumption-state.component';
import { EstimatedAmountsNoteComponent } from '../../ui/estimated-amounts-note/estimated-amounts-note.component';
import { ProviderFundsDrawerComponent } from '../../ui/provider-funds-drawer/provider-funds-drawer.component';

/** A provider as the table and the cards show it: every amount already formatted once. */
export interface ProviderView {
  providerKey: string;
  displayName: string;
  funded: string;
  consumed: string;
  remaining: string;
  consumedPct: string;
  liveStatus: ProviderConsumption['liveStatus'];
  /** Date and time of the last funds update, or null when it was never set. */
  lastUpdate: string | null;
}

/**
 * Administration screen: Balance per provider.
 * Route: /admin/ai-consumption/providers
 *
 * Displays AI providers with their current funded balance, consumed cost, remaining funds,
 * and live credit state. Allows administrators to update funded balance via a side drawer
 * with idempotent mutations. The view (`view=cards`) lives in the URL, as in the other
 * screens of the slice.
 */
@Component({
  selector: 'app-consumption-providers-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericTable,
    GenericTableCell,
    GenericViewToggle,
    TPipe,
    ConsumptionStateComponent,
    EstimatedAmountsNoteComponent,
    ProviderFundsDrawerComponent,
  ],
  template: `
    <section class="providers-page" aria-labelledby="providers-page-title">
      <header class="page-header">
        <div>
          <h1 id="providers-page-title" class="page-title">
            {{ 'admin.aiConsumption.providers.title' | t }}
          </h1>
          <p class="page-subtitle">
            {{ 'admin.aiConsumption.providers.subtitle' | t }}
          </p>
        </div>

        <div class="header-actions">
          <generic-view-toggle
            [mode]="viewMode()"
            (modeChange)="onViewModeChange($event)"
            [groupLabel]="'admin.aiConsumption.providers.viewMode' | t"
            [cardsLabel]="'admin.aiConsumption.providers.viewCards' | t"
            [listLabel]="'admin.aiConsumption.providers.viewList' | t"
          />
        </div>
      </header>

      <app-consumption-state
        [loading]="query.isLoading()"
        [problem]="problem()"
        [empty]="items().length === 0"
        [emptyTitleKey]="'admin.aiConsumption.providers.emptyTitle'"
        [emptyDescriptionKey]="'admin.aiConsumption.providers.emptyDescription'"
        (retry)="query.reload()"
      >
        <app-estimated-amounts-note />

        @if (viewMode() === 'list') {
          <div class="table-container">
            <generic-table
              [columns]="columns()"
              [rows]="rows()"
              [searchable]="false"
              [pageSize]="20"
              [caption]="'admin.aiConsumption.providers.tableCaption' | t"
            >
              <ng-template genericTableCell="provider" let-row>
                <div class="provider-cell">
                  <span class="provider-name">{{ row['displayName'] }}</span>
                  <span class="provider-key">{{ row['providerKey'] }}</span>
                </div>
              </ng-template>

              <ng-template genericTableCell="status" let-row>
                @if (row['liveStatus'] === 'LIVE') {
                  <generic-badge tone="success" size="sm">
                    {{ 'admin.aiConsumption.providers.status.live' | t }}
                  </generic-badge>
                } @else {
                  <generic-badge tone="neutral" size="sm">
                    {{ 'admin.aiConsumption.providers.status.declaredOnly' | t }}
                  </generic-badge>
                }
              </ng-template>

              <ng-template genericTableCell="lastUpdate" let-row>
                @if (row['lastUpdate']; as update) {
                  <span class="update-date">{{ update }}</span>
                } @else {
                  <span class="muted">—</span>
                }
              </ng-template>

              <ng-template genericTableCell="actions" let-row>
                <generic-button
                  variant="secondary"
                  size="sm"
                  [attr.aria-label]="
                    'admin.aiConsumption.providers.actions.setFundsAria'
                      | t: { provider: row['displayName'] }
                  "
                  (click)="openFundsDrawerByKey(row.id)"
                >
                  {{ 'admin.aiConsumption.providers.actions.setFunds' | t }}
                </generic-button>
              </ng-template>
            </generic-table>
          </div>
        } @else {
          <div class="cards-grid" role="list">
            @for (item of cards(); track item.providerKey) {
              <generic-card role="listitem" class="provider-card" padding="none">
                <article class="card-content">
                  <header class="card-header">
                    <div class="card-identity">
                      <h3 class="card-title">{{ item.displayName }}</h3>
                      @if (item.displayName.toLowerCase() !== item.providerKey.toLowerCase()) {
                        <span class="provider-key">{{ item.providerKey }}</span>
                      }
                    </div>
                    @if (item.liveStatus === 'LIVE') {
                      <generic-badge tone="success" size="sm">
                        {{ 'admin.aiConsumption.providers.status.live' | t }}
                      </generic-badge>
                    } @else {
                      <generic-badge tone="neutral" size="sm">
                        {{ 'admin.aiConsumption.providers.status.declaredOnly' | t }}
                      </generic-badge>
                    }
                  </header>

                  <dl class="card-metrics">
                    <div class="metric">
                      <dt class="metric-label">
                        {{ 'admin.aiConsumption.providers.cards.funded' | t }}
                      </dt>
                      <dd class="metric-value">{{ item.funded }}</dd>
                    </div>
                    <div class="metric">
                      <dt class="metric-label">
                        {{ 'admin.aiConsumption.providers.cards.consumed' | t }}
                      </dt>
                      <dd class="metric-value">{{ item.consumed }}</dd>
                    </div>
                    <div class="metric">
                      <dt class="metric-label">
                        {{ 'admin.aiConsumption.providers.cards.remaining' | t }}
                      </dt>
                      <dd class="metric-value remaining">{{ item.remaining }}</dd>
                    </div>
                    <div class="metric">
                      <dt class="metric-label">
                        {{ 'admin.aiConsumption.providers.cards.consumedPct' | t }}
                      </dt>
                      <dd class="metric-value">{{ item.consumedPct }}</dd>
                    </div>
                  </dl>

                  <footer class="card-footer">
                    <div class="update-info">
                      <span class="update-label">
                        {{ 'admin.aiConsumption.providers.cards.lastUpdate' | t }}:
                      </span>
                      <span class="update-value">{{ item.lastUpdate ?? '—' }}</span>
                    </div>
                    <generic-button
                      variant="secondary"
                      size="sm"
                      [attr.aria-label]="
                        'admin.aiConsumption.providers.actions.setFundsAria'
                          | t: { provider: item.displayName }
                      "
                      (click)="openFundsDrawerByKey(item.providerKey)"
                    >
                      {{ 'admin.aiConsumption.providers.actions.setFunds' | t }}
                    </generic-button>
                  </footer>
                </article>
              </generic-card>
            }
          </div>
        }
      </app-consumption-state>

      <app-provider-funds-drawer #fundsDrawer (fundsUpdated)="onFundsUpdated($event)" />
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .providers-page {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .page-title {
      font-size: var(--fs-title-1, 1.5rem);
      font-weight: 700;
      margin: 0 0 0.25rem 0;
      color: var(--tpi-text);
    }

    .page-subtitle {
      font-size: var(--fs-small, 0.875rem);
      color: var(--tpi-text-secondary);
      margin: 0;
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .table-container {
      margin-top: 1rem;
    }

    .provider-cell {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
    }

    .provider-name {
      font-weight: 600;
      color: var(--tpi-text);
    }

    .provider-key {
      font-size: var(--fs-small, 0.75rem);
      color: var(--tpi-text-secondary);
      font-family: var(--font-mono, ui-monospace, monospace);
    }

    .update-date {
      font-size: var(--fs-small, 0.8125rem);
      color: var(--tpi-text-secondary);
    }

    .muted {
      color: var(--tpi-text-secondary);
    }

    .cards-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
      gap: 1rem;
      margin-top: 1rem;
      align-items: stretch;
    }

    .provider-card {
      display: grid;
      height: 100%;
    }

    .card-content {
      display: flex;
      flex-direction: column;
      height: 100%;
      padding: 1.25rem;
      gap: 1rem;
      box-sizing: border-box;
    }

    .card-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 0.5rem;
    }

    .card-identity {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
      min-width: 0;
    }

    .card-title {
      font-size: var(--fs-title-3, 1.125rem);
      font-weight: 600;
      margin: 0;
      color: var(--tpi-text);
      overflow-wrap: anywhere;
    }

    .card-metrics {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.75rem;
      margin: 0;
      padding: 0.75rem 0;
      border-top: 1px solid var(--tpi-border);
      border-bottom: 1px solid var(--tpi-border);
    }

    .metric {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
    }

    .metric-label {
      font-size: var(--fs-small, 0.75rem);
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--tpi-text-secondary);
    }

    .metric-value {
      margin: 0;
      font-size: var(--fs-title-3, 0.9375rem);
      font-weight: 600;
      color: var(--tpi-text);
      font-variant-numeric: tabular-nums;
    }

    .metric-value.remaining {
      color: var(--tpi-primary);
    }

    .card-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
      margin-top: auto;
      padding-top: 0.25rem;
    }

    .update-info {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
      font-size: var(--fs-small, 0.75rem);
      color: var(--tpi-text-secondary);
    }

    .update-label {
      font-size: var(--fs-small, 0.6875rem);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .update-value {
      font-variant-numeric: tabular-nums;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConsumptionProvidersPageComponent {
  private readonly service = inject(AiConsumptionService);
  private readonly i18n = inject(I18nPort);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly fundsDrawer = viewChild<ProviderFundsDrawerComponent>('fundsDrawer');

  private readonly queryParamMap = toSignal(this.route.queryParamMap, { requireSync: true });

  /** Table by default; `view=cards` in the URL shows the cards. */
  readonly viewMode = computed<ViewMode>(() =>
    this.queryParamMap().get('view') === 'cards' ? 'cards' : 'list',
  );

  readonly query = this.service.providersResource();

  readonly items = computed<ProviderConsumption[]>(() =>
    this.query.hasValue() ? (this.query.value()?.items ?? []) : [],
  );

  readonly problem = computed<ConsumptionProblem | null>(() => {
    const error = this.query.error();
    return error ? toConsumptionProblem(error) : null;
  });

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      {
        key: 'provider',
        header: this.i18n.t('admin.aiConsumption.providers.columns.provider'),
        width: '24%',
      },
      {
        key: 'funded',
        header: this.i18n.t('admin.aiConsumption.providers.columns.funded'),
        align: 'right',
        width: '13%',
      },
      {
        key: 'consumed',
        header: this.i18n.t('admin.aiConsumption.providers.columns.consumed'),
        align: 'right',
        width: '13%',
      },
      {
        key: 'remaining',
        header: this.i18n.t('admin.aiConsumption.providers.columns.remaining'),
        align: 'right',
        width: '13%',
      },
      {
        key: 'consumedPct',
        header: this.i18n.t('admin.aiConsumption.providers.columns.consumedPct'),
        align: 'right',
        width: '11%',
      },
      {
        key: 'status',
        header: this.i18n.t('admin.aiConsumption.providers.columns.status'),
        width: '12%',
      },
      {
        key: 'lastUpdate',
        header: this.i18n.t('admin.aiConsumption.providers.columns.lastUpdate'),
        width: '13%',
      },
      {
        key: 'actions',
        header: this.i18n.t('admin.aiConsumption.providers.columns.actions'),
        align: 'right',
        width: '1%',
      },
    ];
  });

  /** Every provider formatted once for the active locale; the table and the cards both read it. */
  readonly cards = computed<ProviderView[]>(() => {
    const locale = this.i18n.locale();
    return this.items().map(item => ({
      providerKey: item.providerKey,
      displayName: item.displayName,
      funded: formatUsd(item.fundedUsd, locale),
      consumed: formatUsd(item.consumedUsd, locale),
      remaining: formatUsd(item.remainingUsd, locale),
      consumedPct: formatPercent(percentOf(item.consumedUsd, item.fundedUsd), locale),
      liveStatus: item.liveStatus,
      lastUpdate: item.lastFundsUpdate ? formatDateTime(item.lastFundsUpdate.at, locale) : null,
    }));
  });

  readonly rows = computed<GenericTableRow[]>(() =>
    this.cards().map(card => ({ ...card, id: card.providerKey, provider: card.displayName })),
  );

  onViewModeChange(mode: ViewMode): void {
    this.navigate({ view: mode === 'cards' ? 'cards' : null });
  }

  openFundsDrawer(provider: ProviderConsumption): void {
    this.fundsDrawer()?.openFor(provider);
  }

  protected openFundsDrawerByKey(providerKey: string): void {
    const provider = this.items().find(p => p.providerKey === providerKey);
    if (provider) {
      this.openFundsDrawer(provider);
    }
  }

  onFundsUpdated(_updated: ProviderConsumption): void {
    this.query.reload();
  }

  /** Keeps the view and the filter in the URL, without a new history entry per click. */
  private navigate(queryParams: Record<string, string | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}

/**
 * Date and time of a funds update in the given locale (the update is a moment, not a day), or the
 * value as it came when it is not a date.
 */
export function formatDateTime(isoString: string, locale: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return date.toLocaleString(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
