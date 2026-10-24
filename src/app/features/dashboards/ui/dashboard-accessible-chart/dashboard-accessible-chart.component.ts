import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import {
  GenericChart,
  GenericChartPoint,
  GenericEmptyState,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

/**
 * Reusable accessible chart wrapper for dashboards.
 * Complies with WCAG 2.2 AA (Guidelines 1.1, 1.3, 1.4, 2.1) by guaranteeing
 * a descriptive `caption` and an equivalent data table (`GenericTable`)
 * toggleable via `GenericViewToggle`, ensuring full access for keyboard
 * and screen-reader users without relying on color alone.
 */
@Component({
  selector: 'app-dashboard-accessible-chart',
  standalone: true,
  imports: [GenericChart, GenericEmptyState, GenericTable, GenericViewToggle, TPipe],
  template: `
    <section class="dashboard-chart-card" [attr.aria-label]="title() || caption()">
      <header class="chart-header">
        @if (title()) {
          <h3 class="chart-title">{{ title() }}</h3>
        }

        @if (hasData()) {
          <div class="toggle-container">
            <generic-view-toggle
              size="control"
              [mode]="viewMode()"
              [groupLabel]="toggleLabel()"
              [cardsLabel]="chartLabel()"
              [listLabel]="tableLabel()"
              (modeChange)="setViewMode($event)"
            />
          </div>
        }
      </header>

      <div class="chart-content">
        @if (!hasData()) {
          <div class="empty-container">
            <generic-empty-state [title]="emptyTitle()" />
          </div>
        } @else if (!isTableView()) {
          <div class="visual-chart-wrapper">
            <generic-chart
              [type]="chartType()"
              [caption]="caption()"
              [data]="chartData()"
              [height]="height()"
              [valueFormat]="valueFormat() ?? null"
            />
            <p class="tpi-sr-only">
              {{ 'dashboards.a11y.chartDescriptionNotice' | t }}
            </p>
          </div>
        } @else {
          <div class="accessible-table-wrapper" role="region" [attr.aria-label]="caption()">
            <generic-table
              [caption]="caption()"
              [columns]="tableColumns()"
              [rows]="tableRows()"
              [searchable]="false"
              [pageSize]="effectivePageSize()"
            />
          </div>
        }
      </div>
    </section>
  `,
  styles: `
    .dashboard-chart-card {
      display: flex;
      flex-direction: column;
      gap: var(--tpi-spacing-4);
      background-color: var(--tpi-surface-card);
      border: var(--tpi-border-width-1) solid var(--tpi-border-subtle);
      border-radius: var(--tpi-radius-lg);
      padding: var(--tpi-spacing-4);
      box-sizing: border-box;
      width: 100%;
    }

    .chart-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: var(--tpi-spacing-2);
    }

    .chart-title {
      font-size: var(--tpi-font-size-base);
      font-weight: var(--tpi-font-weight-semibold);
      color: var(--tpi-text-primary);
      margin: 0;
    }

    .toggle-container {
      display: flex;
      align-items: center;
    }

    .chart-content {
      width: 100%;
      min-height: 260px;
    }

    .visual-chart-wrapper,
    .accessible-table-wrapper,
    .empty-container {
      width: 100%;
    }

    @media (max-width: 640px) {
      .chart-header {
        flex-direction: column;
        align-items: flex-start;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardAccessibleChartComponent {
  /** Chart visualization type supported by GenericChart. */
  readonly chartType = input.required<'bar' | 'line' | 'donut'>();

  /** Accessible caption describing the chart's purpose and contents. */
  readonly caption = input.required<string>();

  /** Data points rendered in the visual chart. */
  readonly chartData = input.required<GenericChartPoint[]>();

  /** Columns definition for the accessible equivalent table. */
  readonly tableColumns = input.required<GenericTableColumn[]>();

  /** Rows data for the accessible equivalent table. */
  readonly tableRows = input.required<GenericTableRow[]>();

  /** Optional card header title. */
  readonly title = input<string>();

  /** Optional formatter function for chart labels and values. */
  readonly valueFormat = input<((value: number) => string) | null>(null);

  /** Optional chart container height in pixels. */
  readonly height = input<number>(260);

  /** Optional page size for the accessible table (defaults to at most 10 rows). */
  readonly pageSize = input<number>();

  private readonly i18n = inject(I18nPort);

  /** Active visualization mode: 'cards' = visual chart, 'list' = accessible data table. */
  protected readonly viewMode = signal<ViewMode>('cards');

  protected readonly isTableView = computed<boolean>(() => this.viewMode() === 'list');

  protected readonly hasData = computed<boolean>(
    () => this.chartData().length > 0 && this.tableRows().length > 0,
  );

  protected readonly effectivePageSize = computed<number>(() => {
    const custom = this.pageSize();
    if (custom && custom > 0) return custom;
    return Math.min(Math.max(this.tableRows().length, 1), 10);
  });

  protected readonly toggleLabel = computed<string>(() => {
    this.i18n.lang();
    return this.i18n.t('dashboards.common.toggleViewLabel');
  });

  protected readonly chartLabel = computed<string>(() => {
    this.i18n.lang();
    return this.i18n.t('dashboards.common.chartView');
  });

  protected readonly tableLabel = computed<string>(() => {
    this.i18n.lang();
    return this.i18n.t('dashboards.common.tableView');
  });

  protected readonly emptyTitle = computed<string>(() => {
    this.i18n.lang();
    return this.i18n.t('dashboards.common.empty');
  });

  protected setViewMode(mode: ViewMode): void {
    this.viewMode.set(mode);
  }
}
