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
import { RouterLink } from '@angular/router';

import { GenericButton, GenericCallout, GenericInput, GenericSkeleton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { isMarketForbidden, marketErrorMessage } from '../../data-access/market-api-error';
import { normalizeSearch, offerDisplayName } from '../../data-access/sales-summary.format';
import { SalesPeriod } from '../../data-access/sales-summary.models';
import { SalesSummaryService } from '../../data-access/sales-summary.service';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';
import { SalesFailuresTableComponent } from '../../ui/sales-failures-table/sales-failures-table.component';
import { SalesOffersTableComponent } from '../../ui/sales-offers-table/sales-offers-table.component';
import { SalesSummaryStatsComponent } from '../../ui/sales-summary-stats/sales-summary-stats.component';

/** Wait after the last keystroke before a typed period is applied: typing a year emits partial dates. */
const PERIOD_DEBOUNCE_MS = 400;

/**
 * Teacher-facing sales summary of one course: coins spent, confirmed and failed
 * orders, sales per offer and failures per reason, for an optional inclusive
 * period. `courseId` is bound from the route (see `marketplace.routes.ts`).
 * An empty period is a valid answer (zeros), not an error; a period whose
 * start is after its end is never requested.
 */
@Component({
  selector: 'app-sales-summary-page',
  imports: [
    RouterLink,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericSkeleton,
    TPipe,
    ManageForbiddenStateComponent,
    SalesFailuresTableComponent,
    SalesOffersTableComponent,
    SalesSummaryStatsComponent,
  ],
  template: `
    @if (forbidden()) {
      <app-manage-forbidden-state />
    } @else {
      <section class="sales">
        <div class="top">
          <div class="head-block">
            <!-- ui-kit#104: GenericBackLink has no routerLink; ui-kit#103: no arrow-left icon -->
            <a class="back" [routerLink]="['/marketplace/manage', courseId()]">
              <!-- ui-kit#103 -->
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="m12 19-7-7 7-7" />
                <path d="M19 12H5" />
              </svg>
              {{ 'salesSummary.back' | t }}
            </a>
            <header>
              <h1>{{ 'salesSummary.title' | t }}</h1>
              <p class="subtitle">{{ 'salesSummary.subtitle' | t }}</p>
            </header>
          </div>

          <fieldset class="period">
            <legend>{{ 'salesSummary.period.legend' | t }}</legend>
            <generic-input type="date" [label]="'salesSummary.period.from' | t" [(value)]="from" />
            <generic-input
              type="date"
              [label]="'salesSummary.period.to' | t"
              [error]="periodError()"
              [(value)]="to"
            />
            @if (hasPeriod()) {
              <generic-button variant="ghost" size="sm" (click)="clearPeriod()">
                {{ 'salesSummary.period.clear' | t }}
              </generic-button>
            }
          </fieldset>
        </div>

        @if (loadingFirstTime()) {
          <div class="loading" aria-busy="true">
            <div class="loading-shapes" aria-hidden="true">
              <generic-skeleton variant="card" />
              <generic-skeleton variant="text" [lines]="5" />
            </div>
            <p class="tpi-sr-only" role="status">{{ 'salesSummary.loading' | t }}</p>
          </div>
        } @else if (errorMessage(); as message) {
          <generic-callout tone="danger" [title]="'salesSummary.error.title' | t">
            <p>{{ message }}</p>
            <generic-button variant="ghost" size="sm" (click)="summary.reload()">
              {{ 'salesSummary.error.retry' | t }}
            </generic-button>
          </generic-callout>
        } @else if (periodInvalid()) {
          <generic-callout tone="warning" [title]="'salesSummary.period.invalid' | t" />
        } @else if (data(); as figures) {
          <app-sales-summary-stats
            [totalCoinsSpent]="figures.totalCoinsSpent"
            [confirmedOrders]="figures.confirmedOrders"
            [failedOrders]="figures.failedOrders"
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
            <app-sales-failures-table [failures]="figures.failures" />
          </div>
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
  private readonly i18n = inject(I18nPort);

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

  readonly hasPeriod = computed(() => this.from() !== '' || this.to() !== '');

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

  // `.value()` throws while the resource is in error state, so it is only read without an error.
  readonly data = computed(() => (this.summary.error() ? undefined : this.summary.value()));

  /**
   * Offers per page. Five rows plus the header and the pager fit the panel
   * under the stats at 1366x768 without scrolling the page.
   */
  readonly offersPageSize = 5;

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

  clearPeriod(): void {
    this.from.set('');
    this.to.set('');
    this.applied.set({ from: '', to: '' });
  }
}
