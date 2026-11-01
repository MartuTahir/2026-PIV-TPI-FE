import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericItemIcon,
  GenericPagination,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { MARKETPLACE_HELP_TOPICS } from '../../help-topics';
import { offerDisplayName, salesNumberFormat } from '../../data-access/sales-summary.format';
import {
  SalesHistoryPage,
  SalesHistorySort,
  SalesHistoryTotals,
  salesItemKey,
} from '../../data-access/sales-summary.models';

/** Each order the backend accepts, with the dictionary key (`salesSummary.history.sort.<key>`). */
const SORT_KEYS: Readonly<Record<SalesHistorySort, string>> = {
  'purchased_at,desc': 'newest',
  'purchased_at,asc': 'oldest',
  'coins_spent,desc': 'mostCoins',
  'coins_spent,asc': 'fewestCoins',
};

/**
 * Purchase history of the course for the professor: who bought what and when, filterable by
 * person and by item, with the orders, units and coins of whatever is filtered. Presentational:
 * the page owns the filters, the page number and the request.
 */
@Component({
  selector: 'app-sales-history-panel',
  imports: [
    HelpHintComponent,
    AnnouncePaginationDirective,
    GenericButton,
    GenericCallout,
    GenericItemIcon,
    GenericPagination,
    GenericSelect,
    GenericSkeleton,
    GenericTable,
    TPipe,
  ],
  template: `
    <section class="history" aria-labelledby="sales-history-title">
      <div class="section-head">
        <div class="section-title-row">
          <h3 id="sales-history-title">{{ 'salesSummary.history.title' | t }}</h3>
          <app-help-hint [topic]="helpTopics.salesHistory" />
        </div>
      </div>

      <div class="filters">
        <generic-select
          [label]="'salesSummary.history.filters.student' | t"
          [options]="studentOptions()"
          [value]="studentId()"
          (valueChange)="studentIdChange.emit($event)"
        />
        <generic-select
          [label]="'salesSummary.history.filters.item' | t"
          [options]="itemOptions()"
          [value]="item()"
          (valueChange)="itemChange.emit($event)"
        />
        <generic-select
          [label]="'salesSummary.history.filters.sort' | t"
          [options]="sortOptions()"
          [value]="sort()"
          (valueChange)="sortChange.emit($any($event))"
        />
        @if (studentId() || item()) {
          <generic-button variant="ghost" size="sm" (click)="clearFilters.emit()">
            {{ 'salesSummary.history.filters.clear' | t }}
          </generic-button>
        }
      </div>

      @if (failed()) {
        <generic-callout tone="danger" [title]="'salesSummary.history.error' | t" [live]="false">
          <generic-button action variant="ghost" size="sm" (click)="retry.emit()">
            {{ 'common.actions.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else if (loading() && !history()) {
        <generic-skeleton variant="text" [lines]="5" />
      } @else {
        <dl class="totals tpi-stat-strip" [attr.aria-busy]="loading()">
          <div>
            <dt class="tpi-k">{{ 'salesSummary.history.totals.orders' | t }}</dt>
            <dd class="tpi-v tpi-num">{{ number(totals().orders) }}</dd>
          </div>
          <div>
            <dt class="tpi-k">{{ 'salesSummary.history.totals.units' | t }}</dt>
            <dd class="tpi-v tpi-num">{{ number(totals().units) }}</dd>
          </div>
          <div>
            <dt class="tpi-k">
              <generic-item-icon kind="coin" [size]="14" aria-hidden="true" />
              {{ 'salesSummary.history.totals.coins' | t }}
            </dt>
            <dd class="tpi-v tpi-num tpi-coin">{{ number(totals().coinsSpent) }}</dd>
          </div>
        </dl>

        <div
          class="table-scroll"
          role="region"
          tabindex="0"
          [attr.aria-label]="'salesSummary.history.title' | t"
        >
          <generic-table
            [caption]="'salesSummary.history.title' | t"
            [columns]="columns()"
            [rows]="rows()"
            [pageSize]="pageSize()"
            [searchable]="false"
            [emptyMessage]="
              (studentId() || item()
                ? 'salesSummary.history.noMatch'
                : 'salesSummary.history.empty'
              ) | t
            "
          />
        </div>

        @if (total() > pageSize()) {
          <generic-pagination
            appAnnouncePagination
            [total]="total()"
            [page]="page()"
            [pageSize]="pageSize()"
            [pageSizeOptions]="noPageSizeChoices"
            [noun]="'salesSummary.history.pager.noun' | t"
            [navLabel]="'common.pagination.nav' | t"
            [showingLabel]="'common.pagination.showing' | t"
            [ofLabel]="'common.pagination.of' | t"
            [previousLabel]="'common.pagination.previous' | t"
            [nextLabel]="'common.pagination.next' | t"
            [pageLabel]="'common.pagination.page' | t"
            [pageSizeLabel]="'common.pagination.pageSize' | t"
            (pageChange)="pageChange.emit($event)"
          />
        }
      }
    </section>
  `,
  styleUrl: './sales-history-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesHistoryPanelComponent {
  protected readonly helpTopics = MARKETPLACE_HELP_TOPICS;
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);

  readonly history = input<SalesHistoryPage | undefined>(undefined);
  readonly loading = input(false);
  readonly failed = input(false);
  /** Student filter; empty means everybody. */
  readonly studentId = input('');
  /** Item filter as `offer:<id>` or `chest:<id>`; empty means every item. */
  readonly item = input('');
  readonly sort = input<SalesHistorySort>('purchased_at,desc');
  /** Zero-based page. */
  readonly page = input(0);
  readonly pageSize = input(10);

  readonly studentIdChange = output<string>();
  readonly itemChange = output<string>();
  readonly sortChange = output<SalesHistorySort>();
  readonly pageChange = output<number>();
  readonly clearFilters = output<void>();
  readonly retry = output<void>();

  protected readonly noPageSizeChoices: number[] = [];

  private readonly numbers = computed(() => salesNumberFormat(this.i18n.lang()));

  protected number(value: number): string {
    return this.numbers().format(value);
  }

  protected readonly totals = computed<SalesHistoryTotals>(
    () => this.history()?.totals ?? { orders: 0, units: 0, coinsSpent: 0 },
  );

  protected readonly total = computed(() => this.history()?.page.totalElements ?? 0);

  /** "Ana Pérez · 150 monedas": the buyers come ranked by coins spent. */
  protected readonly studentOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t('salesSummary.history.filters.allStudents') },
      ...(this.history()?.facets.students ?? []).map(student => ({
        value: student.studentId,
        label: this.withCoins(this.studentName(student.displayName), student.coinsSpent),
      })),
    ];
  });

  protected readonly itemOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t('salesSummary.history.filters.allItems') },
      ...(this.history()?.facets.items ?? []).map(item => ({
        value: salesItemKey(item),
        label: this.withCoins(this.itemName(item.itemName, item.orderKind), item.coinsSpent),
      })),
    ];
  });

  protected readonly sortOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (Object.keys(SORT_KEYS) as SalesHistorySort[]).map(value => ({
      value,
      label: this.i18n.t(`salesSummary.history.sort.${SORT_KEYS[value]}`),
    }));
  });

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const t = (key: string): string => this.i18n.t(`salesSummary.history.columns.${key}`);
    return [
      { key: 'purchasedAt', header: t('purchasedAt') },
      { key: 'student', header: t('student') },
      { key: 'item', header: t('item') },
      { key: 'units', header: t('units'), align: 'right', priority: 'secondary' },
      { key: 'coins', header: t('coins'), align: 'right' },
    ];
  });

  protected readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (this.history()?.content ?? []).map(entry => ({
      purchasedAt: this.format.dateTime(entry.purchasedAt),
      student: this.studentName(entry.displayName),
      item: this.itemName(entry.itemName, entry.orderKind),
      units: this.number(entry.units),
      coins: this.number(entry.coinsSpent),
    }));
  });

  /** A missing name reads as text, never as the raw student UUID. */
  private studentName(name: string | null | undefined): string {
    const trimmed = name?.trim();
    if (trimmed) return trimmed;
    return this.i18n.t('marketplace.goals.manage.detail.unnamedStudent');
  }

  /** Offer names may be dictionary keys of the starter catalog; chests are labelled as such. */
  private itemName(name: string | null | undefined, kind: 'DIRECT' | 'CHEST'): string {
    const label = name?.trim()
      ? offerDisplayName(this.i18n, name)
      : this.i18n.t('salesSummary.offers.unnamed');
    return kind === 'CHEST'
      ? this.i18n.t('salesSummary.history.chestItem', { name: label })
      : label;
  }

  private withCoins(label: string, coins: number): string {
    return this.i18n.t('salesSummary.history.filters.optionWithCoins', {
      label,
      coins: this.number(coins),
    });
  }
}
