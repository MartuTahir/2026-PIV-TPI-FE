import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBackLink,
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericPagination,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  Tone,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import {
  formatScore,
  HistoryRun,
  isFinalRun,
  meetsPar14,
  RunState,
  runTone,
} from '../../data-access/calibration.models';
import { CourseCalibrationRunsService } from '../../data-access/course-calibration-api';

/** Runs per page of the history. */
export const HISTORY_PAGE_SIZE = 20;

/** State filters of the history: they apply to the page on screen. */
export const HISTORY_FILTERS = ['ALL', 'QUEUED', 'RUNNING', 'PASSED', 'FAILED'] as const;
export type HistoryFilter = (typeof HISTORY_FILTERS)[number];

/**
 * @param id a run or version id
 * @returns its first eight characters, enough to tell runs apart in a table
 */
const shortId = (id: string | undefined): string => (id ? id.slice(0, 8) : '—');

/**
 * Calibration history of a course (`/courses/:cohortId/settings/calibration/history`).
 *
 * Every run of the course, newest first and one page at a time, with its state, its PAR-14
 * numbers and a link to its detail. The state filter only narrows the page on screen: the backend
 * pages the whole history and does not filter it.
 */
@Component({
  selector: 'app-calibration-history-page',
  imports: [
    GenericBackLink,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericPagination,
    GenericSegmented,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    RouterLink,
    TPipe,
  ],
  templateUrl: './calibration-history-page.component.html',
  styleUrl: './calibration-history-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationHistoryPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly runs = inject(CourseCalibrationRunsService);
  private readonly i18n = inject(I18nPort);

  readonly pageSize = HISTORY_PAGE_SIZE;
  readonly courseId = computed(() => this.facade.cohort()?.id);
  readonly page = signal(0);
  readonly filter = signal<HistoryFilter>('ALL');

  readonly history = this.runs.historyResource(() => {
    const courseId = this.courseId();
    return courseId ? { courseId, page: this.page(), size: this.pageSize } : undefined;
  });

  readonly backHref = computed(
    () => `/courses/${this.courseId() ?? ''}/settings/calibration?tab=calibration`,
  );
  readonly items = computed(() => this.history.value()?.items ?? []);
  readonly total = computed(() => this.history.value()?.total_elements ?? 0);
  /** How many pages the whole history has: the state filter only sees the one on screen. */
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)));
  readonly filtered = computed(() => {
    const filter = this.filter();
    return filter === 'ALL' ? this.items() : this.items().filter(run => run.state === filter);
  });
  /** Nothing to show yet: the first load, before any page arrived. */
  readonly firstLoad = computed(() => this.history.isLoading() && !this.history.value());

  readonly filterOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return HISTORY_FILTERS.map(value => ({
      value,
      label: this.i18n.t(`courses.calibration.history.filters.${value}`),
      count:
        value === 'ALL'
          ? this.items().length
          : this.items().filter(run => run.state === value).length,
    }));
  });

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string =>
      this.i18n.t(`courses.calibration.history.columns.${key}`);
    return [
      { key: 'created', header: header('created') },
      { key: 'state', header: header('state') },
      { key: 'mae', header: header('mae'), align: 'right' },
      { key: 'max_error', header: header('maxError'), align: 'right' },
      { key: 'rubric', header: header('rubric') },
      { key: 'golden_set', header: header('goldenSet') },
      { key: 'detail', header: header('detail') },
    ];
  });

  readonly rows = computed<GenericTableRow[]>(() =>
    this.filtered().map(run => ({
      id: run.id,
      created: run.created_at ? this.date(run.created_at) : '—',
      state: run.state,
      mae: formatScore(run.mae_final, this.i18n.locale()),
      max_error: formatScore(run.max_individual_error, this.i18n.locale()),
      rubric: shortId(run.rubric_version_id),
      golden_set: shortId(run.golden_set_version_id),
      verdict: this.verdict(run),
    })),
  );

  /** @param value a filter the segmented control emitted */
  setFilter(value: string): void {
    if ((HISTORY_FILTERS as readonly string[]).includes(value)) {
      this.filter.set(value as HistoryFilter);
    }
  }

  /** @param page the zero-based page the pager asked for */
  setPage(page: number): void {
    this.page.set(page);
  }

  /** @param row a table row @returns the detail route of its run */
  runLink(row: GenericTableRow): string {
    return `/courses/${this.courseId() ?? ''}/settings/calibration/runs/${String(row['id'])}`;
  }

  /** @param row a table row @returns the text of its state, never color alone */
  stateText(row: GenericTableRow): string {
    const state = row['state'] as RunState;
    const verdict = row['verdict'];
    const text = this.i18n.t(`courses.calibration.run.state.${state}`);
    return verdict ? `${text} · ${this.i18n.t(String(verdict))}` : text;
  }

  /** @param row a table row @returns the badge tone of its state */
  stateTone(row: GenericTableRow): Tone {
    return runTone(row['state'] as RunState);
  }

  /** A finished run with numbers says whether it meets PAR-14; any other says nothing more. */
  private verdict(run: HistoryRun): string | null {
    if (!isFinalRun(run.state) || run.mae_final === undefined) {
      return null;
    }
    return meetsPar14(run) ? 'courses.calibration.run.pass' : 'courses.calibration.run.fail';
  }

  private date(value: string): string {
    return formatDate(value, 'short', this.i18n.locale());
  }
}
