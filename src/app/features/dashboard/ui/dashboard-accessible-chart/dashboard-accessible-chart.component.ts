import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import {
  GenericChart,
  GenericChartPoint,
  GenericEmptyState,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
  GenericTitle,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

/**
 * Chart for the dashboards that always comes with its text alternative: a required `caption`
 * (the accessible name of the chart and of the table) and a table with the same data, reachable
 * with the view toggle and with the keyboard. A chart alone is not enough for a screen reader
 * user, and the series must not rely on color alone.
 *
 * The table is built from `chartData` (same labels, same formatted values), so both views cannot
 * disagree. Pass `tableColumns` and `tableRows` only when the table needs more columns than the
 * chart shows. Every text the wrapper owns comes from the `dashboards.*` dictionary and follows
 * the active language, including the toggle tooltips and the summary the kit reads for a chart
 * with many points.
 *
 * Pagination of the table: by default every row is shown on one page. The kit pagination has
 * Spanish-only labels ("Mostrando", "de", "filas"), so a consumer that passes `pageSize` accepts
 * them until the kit exposes them.
 */
@Component({
  selector: 'app-dashboard-accessible-chart',
  imports: [GenericChart, GenericEmptyState, GenericTable, GenericTitle, GenericViewToggle, TPipe],
  templateUrl: './dashboard-accessible-chart.component.html',
  styleUrl: './dashboard-accessible-chart.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardAccessibleChartComponent {
  /** Chart type drawn by the kit. */
  readonly chartType = input.required<'bar' | 'line' | 'donut'>();

  /** Accessible name of the chart and of its table: what the data is and for which period. */
  readonly caption = input.required<string>();

  /** Points drawn in the chart, and the source of the default table. */
  readonly chartData = input.required<GenericChartPoint[]>();

  /** Heading of the block; omit it when the page already names the chart. */
  readonly heading = input<string>();

  /** Level of the heading, so it fits the outline of the page. */
  readonly headingLevel = input<1 | 2 | 3>(3);

  /** Formats the values of the chart and of the default table. */
  readonly valueFormat = input<((value: number) => string) | null>(null);

  /** Fixed chart height in pixels; the kit keeps its aspect ratio when omitted. */
  readonly height = input<number | undefined>(undefined);

  /** Columns of the table when it needs more than the label and the value of each point. */
  readonly tableColumns = input<GenericTableColumn[] | null>(null);

  /** Rows of the table when it needs more than the label and the value of each point. */
  readonly tableRows = input<GenericTableRow[] | null>(null);

  /** Rows per page of the table; without it every row is on one page. */
  // TODO(ui-kit#pagination-i18n): GenericTable pagination labels currently default to Spanish
  readonly pageSize = input<number | undefined>(undefined);

  private readonly i18n = inject(I18nPort);

  /** Active view: `cards` is the chart, `list` is the table. */
  protected readonly viewMode = signal<ViewMode>('cards');

  protected readonly isTableView = computed<boolean>(() => this.viewMode() === 'list');

  protected readonly hasData = computed<boolean>(() => (this.chartData() ?? []).length > 0);

  // `translate()` is the reactive API: these follow the language, `t()` alone would not.
  protected readonly toggleLabel = this.i18n.translate('dashboards.common.toggleViewLabel');
  protected readonly chartLabel = this.i18n.translate('dashboards.common.chartView');
  protected readonly tableLabel = this.i18n.translate('dashboards.common.tableView');
  protected readonly chartTooltip = this.i18n.translate('dashboards.common.chartViewTitle');
  protected readonly tableTooltip = this.i18n.translate('dashboards.common.tableViewTitle');
  protected readonly emptyTitle = this.i18n.translate('dashboards.common.empty');
  private readonly labelHeader = this.i18n.translate('dashboards.common.labelColumn');
  private readonly valueHeader = this.i18n.translate('dashboards.common.valueColumn');

  /** Wording of the kit's accessible name for a chart with more than 24 points. */
  protected readonly summaryText = computed<(count: number, max: string) => string>(() => {
    this.i18n.lang();
    return (count: number, max: string): string =>
      this.i18n.t('dashboards.common.chartSummary', { count, max });
  });

  protected readonly resolvedColumns = computed<GenericTableColumn[]>(
    () =>
      this.tableColumns() ?? [
        { key: 'label', header: this.labelHeader() },
        { key: 'value', header: this.valueHeader(), align: 'right' },
      ],
  );

  protected readonly resolvedRows = computed<GenericTableRow[]>(() => {
    const custom = this.tableRows();
    if (custom) {
      return custom;
    }
    const format = this.valueFormat();
    return (this.chartData() ?? []).map(point => ({
      label: point.label,
      value: format ? format(point.value) : point.value,
    }));
  });

  protected readonly effectivePageSize = computed<number>(() => {
    const custom = this.pageSize();
    return custom !== undefined && custom > 0 ? custom : Math.max(this.resolvedRows().length, 1);
  });

  protected setViewMode(mode: ViewMode): void {
    this.viewMode.set(mode);
  }
}
