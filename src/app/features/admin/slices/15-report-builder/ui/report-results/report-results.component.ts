import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { AnnouncePaginationDirective } from '../../../../../../core/a11y/pagination-announcer.directive';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { ListFilterBarComponent } from '../../../../../../shared/ui/list-filter-bar/list-filter-bar.component';

import {
  ReportDimension,
  ReportRunResponse,
  RiskLevel,
} from '../../../../data-access/reports.models';
import { RISK_LEVEL_LABELS, riskLevelLabel } from '../../../../data-access/risk-labels';

import { FreshnessNotice, buildFreshnessNotice } from '../../data-access/freshness';
import {
  TABLE_PAGE_SIZE_OPTIONS,
  dimensionLabel,
  metricLabel,
} from '../../data-access/report-builder.models';
import {
  NO_FILTERS,
  ReportRangeFilter,
  ReportTableFilters,
  ReportTableRow,
  activeFilterCount,
  activeRangeCount,
  distinctValues,
  normalizeText,
  rowMatches,
} from '../../data-access/report-table-filter';
<<<<<<< HEAD
import { hasSurveyMetric } from '../../data-access/survey-metrics';
=======
import { hasSurveyMetric } from '../../data-access/cohort-metrics';
>>>>>>> origin/develop
import { REPORT_BUILDER_HELP_TOPICS } from '../../help-topics';

/** Shown in a cell when the backend has no value for that metric and group. */
export const MISSING_VALUE = '—';

/** A select of the filter bar: one dimension of the report and the values it takes. */
interface DimensionFilter {
  readonly dimension: ReportDimension;
  readonly label: string;
  readonly options: GenericSelectOption[];
}

/** A pair of number fields: the bounds of one metric column. */
interface MetricRange {
  readonly metric: string;
  readonly minLabel: string;
  readonly maxLabel: string;
}

/**
 * Presentational result of a report run (15-T8): every row of the report, the data freshness and
 * the metrics whose source contract is not available yet. The builder loads the whole report, so
 * this component searches, filters and pages it locally: the filter bar above the table, the pager
 * (with the rows per page) right under it. The help of the survey metrics sits beside the heading.
 * Whatever the host projects goes between the heading and the notices (the download of the file).
 */
@Component({
  selector: 'app-report-results',
  imports: [
    AnnouncePaginationDirective,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericTable,
    GenericTitle,
    HelpHintComponent,
    ListFilterBarComponent,
    TPipe,
  ],
  templateUrl: './report-results.component.html',
  styleUrls: [
    '../../../../../../shared/ui/table-pager/table-pager.css',
    './report-results.component.css',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportResultsComponent {
  private readonly format = inject(RegionalFormatService);
  private readonly i18n = inject(I18nPort);

  /** The report as the page loaded it: every row, up to the cap of the builder. */
  readonly response = input.required<ReportRunResponse>();

  /** True while the report loads; marks the results busy for assistive technology. */
  readonly loading = input(false);

  /** Resolved course names by id, when the caller has them. */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  /** Resolved challenge titles by id, when the caller has them. */
  readonly challengeNames = input<ReadonlyMap<string, string>>(new Map());

  protected readonly help = REPORT_BUILDER_HELP_TOPICS;

  /** Rows per page to choose from. */
  protected readonly pageSizeOptions = [...TABLE_PAGE_SIZE_OPTIONS];

  /** Search and filters in force. */
  protected readonly filters = signal<ReportTableFilters>(NO_FILTERS);

  /** Zero-based page asked for; the one shown is clamped to the rows left by the filters. */
  private readonly requestedPage = signal(0);

  protected readonly pageSize = signal(TABLE_PAGE_SIZE_OPTIONS[0]);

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

  /** Every row of the report as the table draws it and the filters read it. */
  protected readonly tableRows = computed<ReportTableRow[]>(() => {
    this.i18n.lang();
    const { groupBy, metrics, rows } = this.response();
    const names: DimensionNames = {
      courses: this.courseNames(),
      challenges: this.challengeNames(),
    };
    return rows.map(row => {
      const cells: Record<string, string | number> = {};
      const dimensions: Record<string, string> = {};
      const values: Record<string, number | null> = {};
      for (const dimension of groupBy) {
        const text = dimensionCell(dimension, row.dimensions[dimension], names, this.i18n);
        cells[dimension] = text;
        dimensions[dimension] = text;
      }
      for (const metric of metrics) {
        const value = row.values[metric] ?? null;
        cells[metric] = value ?? MISSING_VALUE;
        values[metric] = value;
      }
      return {
        cells,
        dimensions,
        values,
        haystack: normalizeText(Object.values(dimensions).join(' ')),
      };
    });
  });

  /** The rows left by the search and the filters. */
  private readonly matchingRows = computed(() =>
    this.tableRows().filter(row => rowMatches(row, this.filters())),
  );

  /** How many rows the search and the filters leave. */
  protected readonly total = computed(() => this.matchingRows().length);

  /** Page on screen, zero-based. */
  protected readonly page = computed(() => {
    const last = Math.max(0, Math.ceil(this.total() / this.pageSize()) - 1);
    return Math.min(this.requestedPage(), last);
  });

  /** The rows of the page on screen: what the table draws. */
  readonly rows = computed<GenericTableRow[]>(() => {
    const start = this.page() * this.pageSize();
    return this.matchingRows()
      .slice(start, start + this.pageSize())
      .map(row => row.cells);
  });

  /** Everything fits in the smallest page: no pager. */
  protected readonly showPager = computed(() => this.total() > TABLE_PAGE_SIZE_OPTIONS[0]);

  /** Filters and search in force, for "Clear filters (n)". */
  protected readonly activeCount = computed(() => activeFilterCount(this.filters()));

  /** Metrics with a bound in force; they live in the disclosure of the bar. */
  protected readonly activeRanges = computed(() => activeRangeCount(this.filters()));

  /** One select per dimension of the report, with the values the rows take. */
  protected readonly dimensionFilters = computed<DimensionFilter[]>(() => {
    const lang = this.i18n.lang();
    const all: GenericSelectOption = { value: '', label: this.i18n.t('common.filters.all') };
    return this.response().groupBy.map(dimension => ({
      dimension,
      label: dimensionLabel(dimension, this.i18n),
      options: [
        all,
        ...distinctValues(this.tableRows(), dimension, lang).map(text => ({
          value: text,
          label: text,
        })),
      ],
    }));
  });

  /** One pair of bounds per metric column. */
  protected readonly metricRanges = computed<MetricRange[]>(() => {
    this.i18n.lang();
    return this.response().metrics.map(metric => {
      const label = metricLabel(metric, this.i18n);
      return {
        metric,
        minLabel: this.i18n.t('admin.reportBuilder.results.filters.rangeMin', { metric: label }),
        maxLabel: this.i18n.t('admin.reportBuilder.results.filters.rangeMax', { metric: label }),
      };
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

  /** Whether the run has a survey metric, which is what the help beside the heading explains. */
  protected readonly hasSurvey = computed(() => hasSurveyMetric(this.response().metrics));

  /** True when the report has more rows than the builder loads: what is shown is the first part. */
  protected readonly truncated = computed(
    () => this.response().totalElements > this.response().rows.length,
  );

  /** The metrics and the grouping of the report, read under the heading. */
  protected readonly subtitle = computed(() => {
    this.i18n.lang();
    const { metrics, groupBy } = this.response();
    const key = 'admin.reportExport.dynamic.summary';
    const grouping =
      groupBy.length === 0
        ? this.i18n.t(`${key}.ungrouped`)
        : this.i18n.t(`${key}.grouping`, {
            grouping: groupBy.map(dimension => dimensionLabel(dimension, this.i18n)).join(', '),
          });
    const named = this.i18n.t(`${key}.metrics`, {
      metrics: metrics.map(metric => metricLabel(metric, this.i18n)).join(', '),
    });
    return `${named} ${grouping}`;
  });

  protected rangeOf(metric: string): ReportRangeFilter {
    return this.filters().ranges[metric] ?? { min: '', max: '' };
  }

  protected onQueryChange(query: string): void {
    this.filters.update(current => ({ ...current, query }));
    this.requestedPage.set(0);
  }

  protected onDimensionChange(dimension: string, chosen: string | undefined): void {
    this.filters.update(current => ({
      ...current,
      dimensions: { ...current.dimensions, [dimension]: chosen ?? '' },
    }));
    this.requestedPage.set(0);
  }

  /** Sets one bound ("min" or "max") of the range filter of a metric column. */
  onBoundChange(metric: string, bound: keyof ReportRangeFilter, value: string): void {
    this.filters.update(current => ({
      ...current,
      ranges: { ...current.ranges, [metric]: { ...this.rangeOf(metric), [bound]: value } },
    }));
    this.requestedPage.set(0);
  }

  protected clearFilters(): void {
    this.filters.set(NO_FILTERS);
    this.requestedPage.set(0);
  }

  protected onPageChange(page: number): void {
    this.requestedPage.set(Math.max(0, page));
  }

  protected onPageSizeChange(size: number): void {
    if (this.pageSizeOptions.includes(size)) {
      this.pageSize.set(size);
      this.requestedPage.set(0);
    }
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
