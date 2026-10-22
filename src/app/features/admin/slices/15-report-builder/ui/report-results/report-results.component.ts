import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  GenericCallout,
  GenericEmptyState,
  GenericPagination,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import {
  ReportDimension,
  ReportRunResponse,
  RiskLevel,
} from '../../../../data-access/reports.models';
import { TPipe } from '../../../../../../core/i18n';

import { FreshnessNotice, buildFreshnessNotice } from '../../data-access/freshness';
import { DIMENSION_LABELS, METRIC_LABELS } from '../../data-access/report-builder.models';
import { RISK_LEVEL_LABELS } from '../../../../data-access/risk-labels';
import { AnnouncePaginationDirective } from '../../../../../../core/a11y/pagination-announcer.directive';

/** Shown in a cell when the backend has no value for that metric and group. */
export const MISSING_VALUE = '—';

/** Said of a course whose name nobody could read, instead of showing a piece of its id. */
const UNNAMED_COURSE = 'Curso sin nombre';

/**
 * Presentational result of a report run (15-T8): one page of rows, the data
 * freshness and the metrics whose source contract is not available yet.
 * Pagination is done by the backend, so it only asks for another page.
 */
@Component({
  selector: 'app-report-results',
  imports: [
    AnnouncePaginationDirective,
    GenericCallout,
    GenericEmptyState,
    GenericPagination,
    GenericTable,
    TPipe,
  ],
  templateUrl: './report-results.component.html',
  styleUrl: './report-results.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportResultsComponent {
  /** One page of the run, as the backend returned it. */
  readonly response = input.required<ReportRunResponse>();

  /** True while another page is loading; marks the results busy for assistive technology. */
  readonly loading = input(false);

  /** Resolved course names by id, when the caller has them. */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  /** Emitted with the zero-based page the user asks for. */
  readonly pageRequested = output<number>();

  /** Dimension columns first, then one column per metric, in the order requested. */
  readonly columns = computed<GenericTableColumn[]>(() => [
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

  readonly rows = computed<GenericTableRow[]>(() => {
    const { groupBy, metrics, rows } = this.response();
    const courseNames = this.courseNames();
    return rows.map(row => {
      const cells: GenericTableRow = {};
      for (const dimension of groupBy) {
        cells[dimension] = dimensionCell(dimension, row.dimensions[dimension], courseNames);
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

  /**
   * The one freshness notice of the run: the cut-off and the late sources when the data is
   * stale, plus the metrics the engine cannot compute yet. It is null when everything is fresh
   * and complete, so nothing is rendered.
   */
  readonly freshnessNotice = computed<FreshnessNotice | null>(() =>
    buildFreshnessNotice(this.response().freshness, this.unavailableLabels()),
  );

  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.response().totalElements / this.response().size)),
  );

  /**
   * Asks the backend for another page; ignored for the page on screen and for a page out of
   * range. A click while a page is loading is still honored: the kit pager has already moved
   * to that page, and the run resource keeps only the latest request, so the rows end up
   * matching the page the pager shows.
   */
  requestPage(page: number): void {
    const current = this.response().page;
    if (page === current || page < 0 || page >= this.totalPages()) {
      return;
    }
    this.pageRequested.emit(page);
  }
}

/**
 * Text of a dimension cell: a risk level shows the same words as the teacher
 * panel ("Riesgo alto"), a course shows its resolved name (or short id until
 * resolved), and any other dimension its raw value (week, challenge).
 */
function dimensionCell(
  dimension: ReportDimension,
  value: string | null | undefined,
  courseNames: ReadonlyMap<string, string>,
): string {
  if (value == null || value.trim() === '') {
    return MISSING_VALUE;
  }
  const trimmed = value.trim();
  if (dimension === 'RISK_LEVEL' && trimmed in RISK_LEVEL_LABELS) {
    return RISK_LEVEL_LABELS[trimmed as RiskLevel];
  }
  if (dimension === 'COURSE') {
    if (trimmed.toUpperCase() === 'ALL') {
      return 'Todos los cursos';
    }
    return courseNames.get(trimmed) ?? UNNAMED_COURSE;
  }
  return trimmed;
}
