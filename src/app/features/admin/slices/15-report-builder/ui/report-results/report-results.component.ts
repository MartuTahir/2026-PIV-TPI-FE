import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericCallout,
  GenericEmptyState,
  GenericPagination,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';

import {
  ReportDimension,
  ReportRunResponse,
  RiskLevel,
} from '../../../../data-access/reports.models';

import { FreshnessNotice, buildFreshnessNotice } from '../../data-access/freshness';
import { dimensionLabel, metricLabel } from '../../data-access/report-builder.models';
import { SurveyNotice, buildSurveyNotice } from '../../data-access/survey-metrics';
import { RISK_LEVEL_LABELS, riskLevelLabel } from '../../../../data-access/risk-labels';
import { AnnouncePaginationDirective } from '../../../../../../core/a11y/pagination-announcer.directive';

/** Shown in a cell when the backend has no value for that metric and group. */
export const MISSING_VALUE = '—';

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
  private readonly format = inject(RegionalFormatService);
  private readonly i18n = inject(I18nPort);
  /** One page of the run, as the backend returned it. */
  readonly response = input.required<ReportRunResponse>();

  /** True while another page is loading; marks the results busy for assistive technology. */
  readonly loading = input(false);

  /** Resolved course names by id, when the caller has them. */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  /** Resolved challenge titles by id, when the caller has them. */
  readonly challengeNames = input<ReadonlyMap<string, string>>(new Map());

  /** Emitted with the zero-based page the user asks for. */
  readonly pageRequested = output<number>();

  /** Dimension columns first, then one column per metric, in the order requested. */
  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      ...this.response().groupBy.map(dimension => ({
        key: dimension,
        header: dimensionLabel(dimension, this.i18n),
      })),
      ...this.response().metrics.map(metric => ({
        key: metric,
        header: metricLabel(metric, this.i18n),
        align: 'right' as const,
      })),
    ];
  });

  readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const { groupBy, metrics, rows } = this.response();
    const names: DimensionNames = {
      courses: this.courseNames(),
      challenges: this.challengeNames(),
    };
    return rows.map(row => {
      const cells: GenericTableRow = {};
      for (const dimension of groupBy) {
        cells[dimension] = dimensionCell(dimension, row.dimensions[dimension], names, this.i18n);
      }
      for (const metric of metrics) {
        cells[metric] = row.values[metric] ?? MISSING_VALUE;
      }
      return cells;
    });
  });

  readonly unavailableLabels = computed(() => {
    this.i18n.lang();
    return this.response().unavailableMetrics.map(metric => metricLabel(metric, this.i18n));
  });

  /**
   * The one freshness notice of the run: the cut-off and the late sources when the data is
   * stale, plus the metrics the engine cannot compute yet. It is null when everything is fresh
   * and complete, so nothing is rendered.
   */
  readonly freshnessNotice = computed<FreshnessNotice | null>(() => {
    this.i18n.lang();
    return buildFreshnessNotice(
      this.response().freshness,
      this.unavailableLabels(),
      this.i18n,
      this.format,
    );
  });

  /**
   * Why a survey cell can read "—" and what the survey metrics leave out. It is null when the
   * run has no survey metric. It is not about freshness, so it stays out of the freshness notice.
   */
  readonly surveyNotice = computed<SurveyNotice | null>(() => {
    this.i18n.lang();
    const { metrics, groupBy } = this.response();
    return buildSurveyNotice(metrics, groupBy, this.i18n);
  });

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

/** Names resolved by the caller for the dimensions that only carry an id. */
interface DimensionNames {
  readonly courses: ReadonlyMap<string, string>;
  readonly challenges: ReadonlyMap<string, string>;
}

/**
 * Text of a dimension cell: a risk level shows the same words as the teacher
 * panel, a course or a challenge shows its resolved name or a translated
 * placeholder (never its id), and the week its raw value. A challenge without
 * a resolved title, the backend's `UNKNOWN` included, reads as unidentified.
 */
function dimensionCell(
  dimension: ReportDimension,
  value: string | null | undefined,
  names: DimensionNames,
  i18n: I18nPort,
): string {
  if (value == null || value.trim() === '') {
    return MISSING_VALUE;
  }
  const trimmed = value.trim();
  if (dimension === 'RISK_LEVEL' && Object.hasOwn(RISK_LEVEL_LABELS, trimmed)) {
    return riskLevelLabel(trimmed as RiskLevel, i18n);
  }
  if (dimension === 'COURSE') {
    if (trimmed.toUpperCase() === 'ALL') {
      return i18n.t('admin.reportBuilder.results.allCourses');
    }
    return names.courses.get(trimmed) ?? i18n.t('admin.reportBuilder.results.unnamedCourse');
  }
  if (dimension === 'CHALLENGE') {
    // `UNKNOWN` is never a key of the map, so it falls into the same placeholder.
    return names.challenges.get(trimmed) ?? i18n.t('admin.reportBuilder.results.unknownChallenge');
  }
  return trimmed;
}
