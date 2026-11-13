import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSkeleton,
  GenericStat,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTablePaginationLabels,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PAGE_SIZE, PAGE_SIZE_OPTIONS, persistedPageSize } from '../../../../core/pagination';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { CourseEvaluationStatusService } from '../../data-access/course-calibration-api';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/**
 * Calibration assignments of a course (`/courses/:cohortId/ai-consumption/calibration/assignments`).
 *
 * Which calibration run grades each challenge (set when a calibration is activated, and frozen
 * from then on), and the attempts that wait for a calibration before the evaluator grades them.
 * Read only: both lists change when a calibration is activated.
 */
@Component({
  selector: 'app-calibration-assignments-page',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSkeleton,
    GenericStat,
    GenericTable,
    GenericTableCell,
    RouterLink,
    TPipe,
  ],
  templateUrl: './calibration-assignments-page.component.html',
  styleUrl: './calibration-assignments-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationAssignmentsPageComponent {
  protected readonly assignmentsPageSize = persistedPageSize(
    PAGE_SIZE.list,
    'courses.calibration.assignments.assigned',
  );
  protected readonly pendingPageSize = persistedPageSize(
    PAGE_SIZE.list,
    'courses.calibration.assignments.pending',
  );
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS.list;

  /** Texts of the built-in pager in the active language. */
  protected readonly paginationLabels = computed<GenericTablePaginationLabels>(() => {
    this.i18n.lang();
    const t = (key: string): string => this.i18n.t(`common.pagination.${key}`);
    return {
      showingLabel: t('showing'),
      ofLabel: t('of'),
      pageSizeLabel: t('pageSize'),
      navLabel: t('nav'),
      previousLabel: t('previous'),
      nextLabel: t('next'),
      pageLabel: t('page'),
    };
  });

  private readonly facade = inject(CohortContextFacade);
  private readonly status = inject(CourseEvaluationStatusService);
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);
  /** The clock the waits count from; it ticks every minute so an open page does not go stale. */
  private readonly now = signal(Date.now());

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), MINUTE_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  readonly courseId = computed(() => this.facade.cohort()?.id);
  readonly assignments = this.status.assignmentsResource(() => this.courseId());
  readonly pending = this.status.pendingResource(() => this.courseId());

  readonly assignmentItems = computed(() => this.assignments.value()?.items ?? []);
  readonly pendingItems = computed(() => this.pending.value()?.items ?? []);
  /** How many challenges already have their grading run fixed. */
  readonly lockedCount = computed(
    () => this.assignmentItems().filter(item => !!item.locked_at).length,
  );
  /** The longest wait among the pending attempts, in milliseconds. */
  readonly longestWaitMs = computed(() => {
    const now = this.now();
    return this.pendingItems().reduce(
      (longest, item) => Math.max(longest, now - Date.parse(item.queued_at)),
      0,
    );
  });

  readonly assignmentColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string =>
      this.i18n.t(`courses.calibration.assignments.columns.${key}`);
    return [
      { key: 'challenge', header: header('challenge') },
      { key: 'run', header: header('run') },
      { key: 'locked', header: header('locked') },
    ];
  });

  /**
   * One row per challenge. The backend sends only ids, so the challenge cell holds its place in the
   * list (the column header says what it counts) and the run is a link: never a piece of an id.
   * TODO(G-CHALLENGE): show the challenge title once the assignments endpoint sends it.
   */
  readonly assignmentRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return this.assignmentItems().map((item, index) => {
      // The link names its challenge for assistive technology; a title replaces the number later.
      const challengeName = this.i18n.t('courses.calibration.assignments.challengeNumber', {
        n: index + 1,
      });
      return {
        id: `${item.challenge_id}:${item.calibration_run_id}`,
        challenge: index + 1,
        run_id: item.calibration_run_id,
        run: this.i18n.t('courses.calibration.assignments.openRun'),
        run_label: this.i18n.t('courses.calibration.assignments.openRunFor', {
          challenge: challengeName,
        }),
        locked: item.locked_at ? this.date(item.locked_at) : '',
      };
    });
  });

  readonly pendingColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string =>
      this.i18n.t(`courses.calibration.pending.columns.${key}`);
    return [
      { key: 'attempt', header: header('attempt') },
      { key: 'state', header: header('state') },
      { key: 'reason', header: header('reason') },
      { key: 'queued', header: header('queued') },
      { key: 'wait', header: header('wait') },
    ];
  });

  /** Each waiting attempt holds its place in the list: the backend sends only its id. */
  readonly pendingRows = computed<GenericTableRow[]>(() => {
    const now = this.now();
    return this.pendingItems().map((item, index) => ({
      id: item.id,
      attempt: index + 1,
      state: item.state,
      reason: item.reason ?? '—',
      queued: this.date(item.queued_at),
      wait: this.waitText(now - Date.parse(item.queued_at)),
    }));
  });

  /** @param row an assignment row @returns the detail route of the run that grades it */
  runLink(row: GenericTableRow): string {
    return `/courses/${this.courseId() ?? ''}/ai-consumption/calibration/runs/${String(row['run_id'])}`;
  }

  /** @param ms a wait in milliseconds @returns it in days, hours or minutes */
  waitText(ms: number): string {
    if (!Number.isFinite(ms) || ms < MINUTE_MS) {
      return this.i18n.t('courses.calibration.pending.wait.lessThanMinute');
    }
    if (ms >= DAY_MS) {
      return this.i18n.t('courses.calibration.pending.wait.days', { n: Math.floor(ms / DAY_MS) });
    }
    if (ms >= HOUR_MS) {
      return this.i18n.t('courses.calibration.pending.wait.hours', { n: Math.floor(ms / HOUR_MS) });
    }
    return this.i18n.t('courses.calibration.pending.wait.minutes', {
      n: Math.floor(ms / MINUTE_MS),
    });
  }

  reload(): void {
    this.assignments.reload();
    this.pending.reload();
  }

  private date(value: string): string {
    return this.regionalFormat.dateTime(value);
  }
}
