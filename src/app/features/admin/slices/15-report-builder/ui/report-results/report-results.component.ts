import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButton, GenericCallout, GenericEmptyState, GenericTable } from '@2026-p4-fe/ui';

import {
  ReportDimension,
  ReportRunResponse,
  RiskLevel,
} from '../../../../data-access/reports.models';
import {
  DIMENSION_LABELS,
  METRIC_LABELS,
  RISK_LEVEL_LABELS,
} from '../../data-access/report-builder.models';

/** Shown in a cell when the backend has no value for that metric and group. */
export const MISSING_VALUE = '—';

/**
 * Column and row shapes of GenericTable. The UI kit exports the component but
 * not these types, so they are declared here with the same structure.
 */
export interface ReportTableColumn {
  key: string;
  header: string;
  align?: 'left' | 'center' | 'right';
}
export type ReportTableRow = Record<string, string | number | boolean | null>;

/**
 * Presentational result of a report run (15-T8): one page of rows, the data
 * freshness and the metrics whose source contract is not available yet.
 * Pagination is done by the backend, so it only asks for another page.
 */
@Component({
  selector: 'app-report-results',
  imports: [DatePipe, GenericButton, GenericCallout, GenericEmptyState, GenericTable],
  templateUrl: './report-results.component.html',
  styleUrl: './report-results.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportResultsComponent {
  /** One page of the run, as the backend returned it. */
  readonly response = input.required<ReportRunResponse>();

  /** True while another page is loading. */
  readonly loading = input(false);

  /** Emitted with the zero-based page the user asks for. */
  readonly pageRequested = output<number>();

  /** Dimension columns first, then one column per metric, in the order requested. */
  readonly columns = computed<ReportTableColumn[]>(() => [
    ...this.response().groupBy.map(dimension => ({
      key: dimension,
      header: DIMENSION_LABELS[dimension],
    })),
    ...this.response().metrics.map(metric => ({
      key: metric,
      header: METRIC_LABELS[metric],
      align: 'right' as const,
    })),
  ]);

  readonly rows = computed<ReportTableRow[]>(() => {
    const { groupBy, metrics, rows } = this.response();
    return rows.map(row => {
      const cells: ReportTableRow = {};
      for (const dimension of groupBy) {
        cells[dimension] = dimensionCell(dimension, row.dimensions[dimension]);
      }
      for (const metric of metrics) {
        cells[metric] = row.values[metric] ?? MISSING_VALUE;
      }
      return cells;
    });
  });

  readonly unavailableLabels = computed(() =>
    this.response().unavailableMetrics.map(metric => METRIC_LABELS[metric]),
  );

  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.response().totalElements / this.response().size)),
  );

  readonly hasPrevious = computed(() => this.response().page > 0);

  readonly hasNext = computed(() => this.response().page + 1 < this.totalPages());

  previous(): void {
    if (this.hasPrevious() && !this.loading()) {
      this.pageRequested.emit(this.response().page - 1);
    }
  }

  next(): void {
    if (this.hasNext() && !this.loading()) {
      this.pageRequested.emit(this.response().page + 1);
    }
  }
}

/**
 * Text of a dimension cell: a risk level shows the same words as the teacher
 * panel ("Riesgo alto"), any other dimension its raw value (week, challenge, course).
 */
function dimensionCell(dimension: ReportDimension, value: string | undefined): string {
  if (value === undefined) {
    return MISSING_VALUE;
  }
  if (dimension === 'RISK_LEVEL' && value in RISK_LEVEL_LABELS) {
    return RISK_LEVEL_LABELS[value as RiskLevel];
  }
  return value;
}
