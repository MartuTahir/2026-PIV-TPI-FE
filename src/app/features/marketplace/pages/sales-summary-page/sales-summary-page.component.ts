import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericIcon,
  GenericDateField,
  GenericItemIcon,
  GenericProgress,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  ItemKind,
} from '@2026-p4-fe/ui';

import { formatIsoDay } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { CatalogManageService, mapOffer } from '../../data-access/catalog-manage.service';
import { ItemType } from '../../data-access/catalog-manage.models';
import { publicationState } from '../../data-access/offer-publication';
import { isMarketForbidden, marketErrorMessage } from '../../data-access/market-api-error';
import { normalizeSearch, offerDisplayName } from '../../data-access/sales-summary.format';
import { SalesHistorySort, SalesPeriod } from '../../data-access/sales-summary.models';
import { SalesSummaryService } from '../../data-access/sales-summary.service';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';
import { ManageMarketNavComponent } from '../manage-market-nav/manage-market-nav.component';
import { SalesFailuresTableComponent } from '../../ui/sales-failures-table/sales-failures-table.component';
import { SalesHistoryPanelComponent } from '../../ui/sales-history-panel/sales-history-panel.component';
import { SalesOffersTableComponent } from '../../ui/sales-offers-table/sales-offers-table.component';
import { SalesSummaryStatsComponent } from '../../ui/sales-summary-stats/sales-summary-stats.component';

/** Wait after the last keystroke before a typed period is applied: typing a year emits partial dates. */
const PERIOD_DEBOUNCE_MS = 400;

/** Period presets: the last 7 or 30 days, the whole course (no bounds), or typed dates. */
const PRESETS = ['week', 'month', 'course', 'custom'] as const;
export type SalesPeriodPreset = (typeof PRESETS)[number];

/** Item types in the order the store lists them, with their sprite and progress tone. */
const ITEM_TYPES: readonly {
  readonly type: ItemType;
  readonly kind: ItemKind;
  readonly tone: 'primary' | 'secondary' | 'gold' | 'danger';
}[] = [
  { type: 'SHIELD', kind: 'shield', tone: 'primary' },
  { type: 'BOOST_XP', kind: 'xp-boost', tone: 'secondary' },
  { type: 'BOOST_COINS', kind: 'coins-boost', tone: 'gold' },
  { type: 'LIFE', kind: 'heart', tone: 'danger' },
];

/** `yyyy-MM-dd` of a local date, the format the summary takes. */
function isoDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Análisis section of the professor market: the catalog of today (offers, active ones, units
 * sold and coins spent, apart from any period) and the sales of a period (coins spent, confirmed
 * and failed orders, average per order, sales per offer, failures per reason and units per item
 * type). The period is a preset (last 7 or 30 days, the whole course) or typed dates. `courseId` is bound from the route (see `marketplace.routes.ts`).
 * An empty period is a valid answer (zeros), not an error; a period whose
 * start is after its end is never requested.
 */
@Component({
  selector: 'app-sales-summary-page',
  imports: [
    ErrorStateComponent,
    GenericButton,
    GenericCallout,
    GenericIcon,
    GenericDateField,
    GenericItemIcon,
    GenericProgress,
    GenericSelect,
    GenericSkeleton,
    TPipe,
    ManageForbiddenStateComponent,
    ManageMarketNavComponent,
    SalesFailuresTableComponent,
    SalesHistoryPanelComponent,
    SalesOffersTableComponent,
    SalesSummaryStatsComponent,
  ],
  template: `
    @if (forbidden()) {
      <app-manage-forbidden-state />
    } @else {
      <section class="page">
        <app-manage-market-nav [courseId]="courseId()" section="analysis" />

        <div class="analysis-head">
          <div class="section-head">
            <h2>{{ 'marketplace.professor.analysis.title' | t }}</h2>
            <p class="muted">{{ 'marketplace.professor.analysis.subtitle' | t }}</p>
          </div>
          <div class="period">
            @if (preset() === 'custom') {
              <generic-date-field
                [label]="'salesSummary.period.from' | t"
                [placeholder]="'common.dateField.placeholder' | t"
                [pickerLabel]="'common.dateField.picker' | t"
                [previousMonthLabel]="'common.dateField.previousMonth' | t"
                [nextMonthLabel]="'common.dateField.nextMonth' | t"
                [invalidLabel]="'common.dateField.invalid' | t"
                [outOfRangeLabel]="'common.dateField.outOfRange' | t"
                [locale]="i18n.locale()"
                [(value)]="from"
              />
              <generic-date-field
                [label]="'salesSummary.period.to' | t"
                [placeholder]="'common.dateField.placeholder' | t"
                [pickerLabel]="'common.dateField.picker' | t"
                [previousMonthLabel]="'common.dateField.previousMonth' | t"
                [nextMonthLabel]="'common.dateField.nextMonth' | t"
                [invalidLabel]="'common.dateField.invalid' | t"
                [outOfRangeLabel]="'common.dateField.outOfRange' | t"
                [locale]="i18n.locale()"
                [error]="periodError()"
                [(value)]="to"
              />
              <!-- Default size: the same height as the date fields and the period select beside it. -->
              <generic-button variant="ghost" (click)="clearPeriod()">
                {{ 'salesSummary.period.clear' | t }}
              </generic-button>
            }
            <generic-select
              [ariaLabel]="'salesSummary.period.legend' | t"
              [options]="presetOptions()"
              [value]="preset()"
              (valueChange)="pickPreset($event)"
            />
          </div>
        </div>

        <section class="catalog-stats" aria-labelledby="analysis-catalog">
          <div class="section-head">
            <h3 id="analysis-catalog">{{ 'marketplace.professor.analysis.catalogTitle' | t }}</h3>
            <p class="muted">{{ 'marketplace.professor.analysis.catalogHint' | t }}</p>
          </div>
          @if (catalogFailed()) {
            <generic-callout
              tone="danger"
              density="compact"
              [title]="'marketplace.professor.analysis.catalogFailed' | t"
            >
              <generic-button action variant="ghost" size="sm" (click)="catalog.reload()">
                {{ 'common.actions.retry' | t }}
              </generic-button>
            </generic-callout>
          } @else {
            <dl class="stats tpi-stat-strip" [attr.aria-busy]="catalog.isLoading()">
              <div>
                <dt class="tpi-k">
                  <generic-icon name="bag" [size]="14" />
                  {{ 'marketplace.manage.statOffers' | t }}
                </dt>
                <dd class="tpi-v tpi-num">{{ catalogStat(offers().length) }}</dd>
              </div>
              <div>
                <dt class="tpi-k">
                  <generic-icon name="check" [size]="14" />
                  {{ 'marketplace.manage.statActive' | t }}
                </dt>
                <dd class="tpi-v tpi-num">{{ catalogStat(activeOffers()) }}</dd>
              </div>
              <div>
                <dt class="tpi-k">
                  <generic-icon name="users" [size]="14" />
                  {{ 'marketplace.manage.statSold' | t }}
                </dt>
                <dd class="tpi-v tpi-num">{{ catalogStat(unitsSold()) }}</dd>
              </div>
              <div>
                <dt class="tpi-k">
                  <generic-item-icon kind="coin" [size]="14" aria-hidden="true" />
                  {{ 'marketplace.manage.statCoins' | t }}
                </dt>
                <dd class="tpi-v tpi-num tpi-coin">{{ catalogStat(coinsSpent()) }}</dd>
              </div>
            </dl>
          }
        </section>

        <section class="period-sales" aria-labelledby="analysis-sales">
          <div class="section-head">
            <h3 id="analysis-sales">{{ 'marketplace.professor.analysis.periodTitle' | t }}</h3>
            <p class="muted">{{ periodText() }}</p>
          </div>
          @if (loadingFirstTime()) {
            <div class="loading" aria-busy="true">
              <div class="loading-shapes" aria-hidden="true">
                <generic-skeleton variant="card" />
                <generic-skeleton variant="text" [lines]="5" />
              </div>
            </div>
            <p class="tpi-sr-only" role="status">{{ 'salesSummary.loading' | t }}</p>
          } @else if (errorMessage(); as message) {
            <app-error-state
              [title]="'salesSummary.error.title' | t"
              [description]="message"
              [retryLabel]="'salesSummary.error.retry' | t"
              (retry)="summary.reload()"
            />
          } @else if (periodInvalid()) {
            <!-- The "Hasta" field error already announces this sentence. -->
            <generic-callout
              tone="warning"
              [live]="false"
              [title]="'salesSummary.period.invalid' | t"
            />
          } @else if (data(); as figures) {
            <app-sales-summary-stats
              [totalCoinsSpent]="figures.totalCoinsSpent"
              [confirmedOrders]="figures.confirmedOrders"
              [failedOrders]="figures.failedOrders"
              [averagePerOrder]="averagePerOrder()"
            />
            <div class="panels">
              <app-sales-offers-table
                [offers]="pageOffers()"
                [total]="filteredOffers().length"
                [search]="offerSearch()"
                (searchChange)="offerSearch.set($event)"
                [page]="offersPage()"
                [pageSize]="offersPageSize"
                (pageChange)="offersPage.set($event)"
              />
              <div class="side">
                <app-sales-failures-table [failures]="figures.failures" />
                <section class="types" aria-labelledby="analysis-types">
                  <h4 id="analysis-types">{{ 'marketplace.professor.analysis.byType' | t }}</h4>
                  @if (catalogFailed()) {
                    <!-- The type of each sold offer comes from the catalog: without it every bar would read 0. -->
                    <p class="muted">
                      {{ 'marketplace.professor.analysis.byTypeUnavailable' | t }}
                    </p>
                  }
                  @for (row of catalogFailed() ? [] : unitsByType(); track row.type) {
                    <div class="type-row">
                      <span class="type-name">
                        <generic-item-icon [kind]="row.kind" [size]="20" />
                        {{ row.label }}
                      </span>
                      <span class="tpi-num">{{ row.units }}</span>
                      <generic-progress
                        class="type-bar"
                        size="sm"
                        [value]="row.percent"
                        [tone]="row.tone"
                        [label]="row.barLabel"
                      />
                    </div>
                  }
                </section>
              </div>
            </div>
          }
        </section>

        @if (!periodInvalid()) {
          <app-sales-history-panel
            [history]="history.error() ? undefined : history.value()"
            [loading]="history.isLoading()"
            [failed]="!!history.error()"
            [studentId]="historyStudent()"
            (studentIdChange)="historyStudent.set($event)"
            [item]="historyItem()"
            (itemChange)="historyItem.set($event)"
            [sort]="historySort()"
            (sortChange)="historySort.set($event)"
            [page]="historyPage()"
            [pageSize]="historyPageSize"
            (pageChange)="historyPage.set($event)"
            (clearFilters)="historyStudent.set(''); historyItem.set('')"
            (retry)="history.reload()"
          />
        }
      </section>
    }
  `,
  styleUrl: './sales-summary-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesSummaryPageComponent {
  private readonly salesService = inject(SalesSummaryService);
  private readonly permissions = inject(PermissionsService);
  protected readonly i18n = inject(I18nPort);
  private readonly catalogService = inject(CatalogManageService);

  /** Route param `:courseId` bound via `withComponentInputBinding`. */
  readonly courseId = input.required<string>();

  /** Period bounds as typed in the date inputs, `yyyy-MM-dd`; empty means open. */
  readonly from = signal('');
  readonly to = signal('');

  /** The period the summary is requested for: `from`/`to` once typing has paused. */
  private readonly applied = signal<SalesPeriod>(
    { from: '', to: '' },
    { equal: (a, b) => a.from === b.from && a.to === b.to }, // an unchanged period must not refetch
  );

  /** The whole course by default: no bounds, as the summary was always first read. */
  readonly preset = signal<SalesPeriodPreset>('course');

  readonly presetOptions = computed((): GenericSelectOption[] => {
    this.i18n.lang();
    return PRESETS.map(value => ({
      value,
      label: this.i18n.t(`marketplace.professor.analysis.preset.${value}`),
    }));
  });

  /** "Del 01/01/2026 al 31/01/2026." for the period in view, or "Toda la cursada." */
  readonly periodText = computed(() => {
    this.i18n.lang();
    const { from, to } = this.applied();
    if (!from && !to) return this.i18n.t('marketplace.professor.analysis.wholeCourse');
    return this.i18n.t('marketplace.professor.analysis.range', {
      from: from
        ? (formatIsoDay(from, this.i18n.locale()) ?? from)
        : this.i18n.t('marketplace.professor.analysis.start'),
      to: to
        ? (formatIsoDay(to, this.i18n.locale()) ?? to)
        : this.i18n.t('marketplace.professor.analysis.today'),
    });
  });

  /** True when both applied bounds are set and the start is after the end. */
  protected readonly periodInvalid = computed(() => {
    const { from, to } = this.applied();
    return !!from && !!to && from > to; // ISO dates compare as strings
  });

  readonly periodError = computed(() => {
    this.i18n.lang();
    return this.periodInvalid() ? this.i18n.t('salesSummary.period.invalid') : '';
  });

  private readonly canView = computed(() => this.permissions.can('editCourseCatalog'));

  /** Idle (no request) for a user who may not see it and for an invalid period. */
  readonly summary = this.salesService.salesSummaryResource(
    () => (this.canView() && !this.periodInvalid() ? this.courseId() : undefined),
    this.applied,
  );

  /** Filters of the purchase history: a person, an item (`offer:<id>`/`chest:<id>`) and the order. */
  readonly historyStudent = signal('');
  readonly historyItem = signal('');
  readonly historySort = signal<SalesHistorySort>('purchased_at,desc');
  readonly historyPageSize = 10;

  /** Zero-based page of the history; back to the first one when the period or a filter changes. */
  readonly historyPage = linkedSignal<unknown, number>({
    source: () => ({
      period: this.applied(),
      student: this.historyStudent(),
      item: this.historyItem(),
      sort: this.historySort(),
    }),
    computation: () => 0,
  });

  /** Who bought what in the applied period; idle like the summary. */
  readonly history = this.salesService.salesHistoryResource(
    () => (this.canView() && !this.periodInvalid() ? this.courseId() : undefined),
    () => ({
      ...this.applied(),
      studentId: this.historyStudent(),
      item: this.historyItem(),
      sort: this.historySort(),
      page: this.historyPage(),
      size: this.historyPageSize,
    }),
  );

  /** The catalog of today, for the Catálogo stats and the item type of each sold offer. */
  readonly catalog = this.catalogService.catalogResource(() =>
    this.canView() ? this.courseId() : undefined,
  );
  protected readonly catalogFailed = computed(
    () => !!this.catalog.error() && !isMarketForbidden(this.catalog.error()),
  );
  readonly offers = computed(() =>
    this.catalog.error() ? [] : (this.catalog.value()?.map(mapOffer) ?? []),
  );
  /** Expired offers keep `active = true` in tpi-market, so they are not counted as active. */
  readonly activeOffers = computed(() => {
    const now = new Date();
    return this.offers().filter(offer => publicationState(offer, now) === 'ACTIVE').length;
  });
  readonly unitsSold = computed(() =>
    this.offers().reduce((sum, offer) => sum + (offer.unitsSold || 0), 0),
  );
  /**
   * Units sold at the offer's current price. An approximation: the backend does not send the
   * revenue of the catalog, and a price edited after some sales skews it.
   */
  readonly coinsSpent = computed(() =>
    this.offers().reduce((sum, offer) => sum + (offer.unitsSold || 0) * offer.coinPrice, 0),
  );

  // `.value()` throws while the resource is in error state, so it is only read without an error.
  readonly data = computed(() => (this.summary.error() ? undefined : this.summary.value()));

  /**
   * Offers per page. Ten rows plus the header and the pager are meant to fit the panel under the
   * stats at 1366x768 without scrolling the page.
   */
  readonly offersPageSize = 10;

  /** Term the offers are searched by (all of them, not just the visible page). */
  readonly offerSearch = signal('');

  /** Every offer whose name matches the search, ignoring case and accents. */
  readonly filteredOffers = computed(() => {
    const term = normalizeSearch(this.offerSearch());
    const offers = this.data()?.offers ?? [];
    return term
      ? offers.filter(offer =>
          normalizeSearch(offer.offerName && offerDisplayName(this.i18n, offer.offerName)).includes(
            term,
          ),
        )
      : offers;
  });

  /** Zero-based page of the offers table; back to the first one on a new period, answer or search. */
  readonly offersPage = linkedSignal<unknown, number>({
    source: () => ({
      data: this.data(),
      period: this.applied(),
      term: this.offerSearch(),
    }),
    computation: () => 0,
  });

  readonly pageOffers = computed(() => {
    const start = this.offersPage() * this.offersPageSize;
    return this.filteredOffers().slice(start, start + this.offersPageSize);
  });

  /** Coins per confirmed order in the period, rounded; `null` without confirmed orders. */
  readonly averagePerOrder = computed(() => {
    const figures = this.data();
    return figures && figures.confirmedOrders > 0
      ? Math.round(figures.totalCoinsSpent / figures.confirmedOrders)
      : null;
  });

  /** Units sold in the period per item type; an offer gets its type from today's catalog. */
  readonly unitsByType = computed(() => {
    this.i18n.lang();
    const typeOf = new Map(this.offers().map(offer => [offer.id, offer.itemType]));
    const units = new Map<ItemType, number>();
    for (const sold of this.data()?.offers ?? []) {
      const type = typeOf.get(sold.offerId);
      if (type) units.set(type, (units.get(type) ?? 0) + sold.unitsSold);
    }
    const max = Math.max(1, ...units.values());
    return ITEM_TYPES.map(({ type, kind, tone }) => {
      const label = this.i18n.t(`marketplace.professor.itemType.${type}`);
      const count = units.get(type) ?? 0;
      return {
        type,
        kind,
        tone,
        label,
        units: count,
        percent: Math.round((count / max) * 100),
        barLabel: this.i18n.t('marketplace.professor.analysis.unitsOf', { type: label }),
      };
    });
  });

  /** A catalog figure, or a dash while the catalog has not answered. */
  protected catalogStat(value: number): string {
    return this.catalog.hasValue() ? new Intl.NumberFormat(this.i18n.locale()).format(value) : '—';
  }

  /** Whole page renders the forbidden state instead of its content when true. */
  readonly forbidden = computed(() => !this.canView() || isMarketForbidden(this.summary.error()));

  /** Skeleton only before the first answer: a reload keeps the page in place. */
  readonly loadingFirstTime = computed(() => this.summary.isLoading() && !this.summary.hasValue());

  readonly errorMessage = computed(() => {
    const error = this.summary.error();
    if (!error || isMarketForbidden(error)) return undefined;
    this.i18n.lang();
    return marketErrorMessage(this.i18n, error, this.i18n.t('salesSummary.error.fallback'));
  });

  constructor() {
    effect(onCleanup => {
      const period = { from: this.from(), to: this.to() };
      const timer = setTimeout(() => this.applied.set(period), PERIOD_DEBOUNCE_MS);
      onCleanup(() => clearTimeout(timer));
    });
  }

  /** Applies a preset right away; "custom" keeps the period until dates are typed. */
  pickPreset(value: string): void {
    const preset = PRESETS.find(candidate => candidate === value);
    if (!preset) return;
    this.preset.set(preset);
    if (preset === 'custom') return;
    const today = new Date();
    const back = preset === 'week' ? 6 : preset === 'month' ? 29 : null;
    const from =
      back === null
        ? ''
        : isoDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() - back));
    const to = back === null ? '' : isoDay(today);
    this.from.set(from);
    this.to.set(to);
    this.applied.set({ from, to });
  }

  /** Back to the whole course. */
  clearPeriod(): void {
    this.preset.set('course');
    this.from.set('');
    this.to.set('');
    this.applied.set({ from: '', to: '' });
  }
}
