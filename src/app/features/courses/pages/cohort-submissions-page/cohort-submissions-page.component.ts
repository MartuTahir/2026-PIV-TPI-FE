import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

import { of } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSearchField,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  type GenericTableAction,
  type GenericTableColumn,
  type GenericTablePaginationLabels,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { HttpGenericService, skipErrorToast, valueOr } from '../../../../core/http';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PAGE_SIZE, PAGE_SIZE_OPTIONS, persistedPageSize } from '../../../../core/pagination';
import { foldText } from '../../../../core/utils/fold-text';
import { pollEvery } from '../../../../core/utils/poll-every';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGradesService } from '../../data-access/cohort-grades.service';
import { challengeSubmissions } from '../../data-access/cohort-grades.view';
import { PendingCorrectionQueue } from '../../data-access/pending-correction-queue';
import {
  PendingCorrection,
  PendingCorrectionsResult,
  PendingCorrectionsService,
  PendingScope,
  pendingReviewCommands,
} from '../../data-access/pending-corrections.service';
import {
  type PracticalIntegritySummary,
  type TheorySubmissionsSummary,
  practicalIntegritySummaryPath,
  theorySubmissionsSummaryPath,
} from '../../data-access/submissions-summary.models';

/** Deliveries arrive while the page stays open: counts and the pending list are read again this often. */
const SUBMISSIONS_REFRESH_MS = 30_000;

/** The list the table shows: the challenges, or the submissions of one kind in place of them. */
type SubmissionsView = 'challenges' | 'pending' | 'appeals' | 'integrity';

/** The views that narrow the challenges to those with something of one kind. */
type NarrowView = 'appeals' | 'integrity';

/**
 * Most challenges a page of each summary may carry, the backends' maximum.
 * shortcut: one page holds a course (a few dozen challenges); read the next pages if one ever has more.
 */
const SUMMARY_PAGE_SIZE = 100;

/**
 * The challenges of a theoretical summary with something of the view, or null when one of them is
 * a quiz linked to no challenge: the table cannot tell where it goes and lists every challenge.
 */
function theoryIds(
  summary: TheorySubmissionsSummary,
  view: NarrowView,
): ReadonlySet<string> | null {
  const ids = summary.challenges.content
    .filter(row => (view === 'appeals' ? row.openAppeals > 0 : (row.openAlerts ?? 0) > 0))
    .map(row => row.challengeId);
  if (ids.includes(null)) return null;
  return new Set(ids.filter((id): id is string => id !== null));
}

/** The challenges of a practical summary with some attempt under a similarity alert. */
function practicalIds(summary: PracticalIntegritySummary): ReadonlySet<string> {
  return new Set(
    summary.challenges
      .filter(row => row.attemptsWithSimilarityAlert > 0)
      .map(row => row.challengeId),
  );
}

/** Where the texts of each list of submissions live. */
const VIEW_KEYS = {
  pending: 'courses.submissions.queue',
  appeals: 'courses.submissions.appealed',
  integrity: 'courses.submissions.flagged',
} as const;

/**
 * "Entregas" of a course: one row per challenge with how many students submitted, passed and wait for
 * a correction, the most pending first, and the way into the submission tracking of each one. The
 * counts come from the same gradebook the grades tab reads, so they always agree with it.
 */
@Component({
  selector: 'app-cohort-submissions-page',
  imports: [
    ErrorStateComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSearchField,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    PageComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page
      [title]="'courses.submissions.title' | t"
      [subtitle]="'courses.submissions.description' | t"
      backHidden
    >
      <!-- Wrapped: app-page projects anything matching [actions] into its header, and the table binds [actions]. -->
      <div class="submissions">
        @switch (state()) {
          @case ('loading') {
            <generic-skeleton variant="text" [lines]="skeletonLines" />
          }
          @case ('error') {
            <app-error-state
              [title]="'courses.submissions.error.title' | t"
              [description]="'courses.submissions.error.description' | t"
              [retryLabel]="'common.actions.retry' | t"
              (retry)="gradebook.reload()"
            />
          }
          @case ('empty') {
            <generic-empty-state
              [title]="'courses.submissions.empty.title' | t"
              [description]="'courses.submissions.empty.description' | t"
            />
          }
          @default {
            <!-- The kit search field in the table's own size and place, with the pending button beside it. -->
            <div class="table-area">
              <div class="toolbar-row">
                <generic-search-field
                  class="search"
                  size="sm"
                  [(value)]="search"
                  [placeholder]="searchLabel()"
                  [label]="searchLabel()"
                  [clearLabel]="'courses.submissions.clearSearch' | t"
                />
                @for (filter of filters(); track filter.view) {
                  <generic-button
                    variant="secondary"
                    size="sm"
                    [disabled]="view() !== filter.view && filter.count === 0"
                    (click)="toggleView(filter.view)"
                  >
                    {{
                      view() === filter.view
                        ? ('courses.submissions.queue.showAll' | t)
                        : (filter.label | t: { count: filter.count ?? '…' })
                    }}
                  </generic-button>
                }
              </div>
              @if (showPending()) {
                @if (pendingList.isLoading() && !pendingResult()) {
                  <generic-skeleton variant="text" [lines]="skeletonLines" />
                } @else if (pendingList.error() && !pendingResult()) {
                  <!-- ui-review: [title] is an input of app-error-state, not a native title attribute -->
                  <app-error-state
                    [title]="'courses.submissions.queue.error.title' | t"
                    [description]="'courses.submissions.queue.error.description' | t"
                    [retryLabel]="'common.actions.retry' | t"
                    (retry)="pendingList.reload()"
                  />
                } @else {
                  <generic-table
                    [caption]="'courses.submissions.queue.caption' | t"
                    [searchable]="false"
                    [columns]="pendingColumns()"
                    [rows]="pendingRows()"
                    rowKey="id"
                    [(pageSize)]="tablePageSize"
                    [pageSizeOptions]="pageSizeOptions"
                    allowCustomPageSize
                    [paginationLabels]="pendingPaginationLabels()"
                    [rangeLabel]="pendingRangeLabel"
                    [emptyMessage]="'courses.submissions.queue.empty' | t"
                    [actions]="pendingActions()"
                    [actionsHeader]="'courses.submissions.actions' | t"
                    actionsMode="buttons"
                    (actionClick)="startQueue($event.row)"
                    (rowClick)="startQueue($event)"
                  />
                }
              } @else if (narrowWait(); as wait) {
                @if (wait.failed) {
                  <!-- ui-review: [title] is an input of app-error-state, not a native title attribute -->
                  <app-error-state
                    [title]="wait.keys + '.error.title' | t"
                    [description]="wait.keys + '.error.description' | t"
                    [retryLabel]="'common.actions.retry' | t"
                    (retry)="wait.retry()"
                  />
                } @else {
                  <generic-skeleton variant="text" [lines]="skeletonLines" />
                }
              } @else {
                <generic-table
                  [caption]="'courses.submissions.caption' | t"
                  [searchable]="false"
                  [columns]="columns()"
                  [rows]="tableRows()"
                  rowKey="id"
                  [(pageSize)]="tablePageSize"
                  [pageSizeOptions]="pageSizeOptions"
                  allowCustomPageSize
                  [paginationLabels]="paginationLabels()"
                  [rangeLabel]="rangeLabel"
                  [emptyMessage]="'courses.submissions.noMatch' | t"
                  [actions]="actions()"
                  [actionsHeader]="'courses.submissions.actions' | t"
                  actionsMode="buttons"
                  (actionClick)="open($event.row)"
                  (rowClick)="open($event)"
                >
                  <!-- The cell template gets the whole row, not the value of the cell. -->
                  <ng-template genericTableCell="submitted" let-row>
                    <generic-badge tone="primary" size="sm">{{ row['submitted'] }}</generic-badge>
                  </ng-template>
                  <ng-template genericTableCell="passed" let-row>
                    <generic-badge tone="success" size="sm">{{ row['passed'] }}</generic-badge>
                  </ng-template>
                </generic-table>
              }
            </div>
          }
        }
      </div>
    </app-page>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .submissions {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }
    .table-area {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }
    .toolbar-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
    }
    /* Same width as the search bar of the kit table: it grows from 240px up to 360px. */
    .search {
      flex: 1 1 15rem;
      max-width: 22.5rem;
    }
  `,
})
export class CohortSubmissionsPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);
  private readonly http = inject(HttpGenericService);

  readonly cohortId = computed(() => this.facade.cohort()?.id);

  /** Which list the table shows: the challenges, or the submissions of one kind in place of them. */
  readonly view = signal<SubmissionsView>('challenges');

  /** The course, while the account may read the theoretical summary (`correction.read`). */
  private readonly theoryCohort = computed(() =>
    this.permissions.can('readTheoreticalChallenges') ? this.cohortId() : undefined,
  );

  /** The course, while the account may read the practical evidence (`assessment-evidence.read`). */
  private readonly practicalCohort = computed(() =>
    this.permissions.can('viewAttemptEvidence') ? this.cohortId() : undefined,
  );

  /**
   * Appeals and open alerts of every theoretical challenge of the course, in one answer. Its alerts
   * are null without `integrity.read`.
   */
  readonly theorySummary = this.http.resource<TheorySubmissionsSummary>(() => {
    const cohortId = this.theoryCohort();
    return cohortId
      ? {
          url: theorySubmissionsSummaryPath(cohortId),
          params: { page: 0, size: SUMMARY_PAGE_SIZE },
          context: skipErrorToast(),
        }
      : undefined;
  });

  /**
   * Similarity alerts of every practical challenge of the course, in one answer. It follows the rules
   * of the integrity board: the evidence permission and a teacher of the course. Practical challenges
   * have no appeals.
   */
  readonly practicalSummary = this.http.resource<PracticalIntegritySummary>(() => {
    const cohortId = this.practicalCohort();
    return cohortId
      ? {
          url: practicalIntegritySummaryPath(cohortId),
          params: { limit: SUMMARY_PAGE_SIZE },
          context: skipErrorToast(),
        }
      : undefined;
  });

  /**
   * The summaries the open view narrows by, each with the challenges it tells: undefined while it
   * is read or after it failed, null when it cannot tell them.
   */
  private readonly narrowSources = computed(() => {
    const view = this.view();
    return view === 'appeals' || view === 'integrity' ? this.sourcesOf(view) : [];
  });

  /** The summaries that tell which challenges have something of one narrowing view. */
  private sourcesOf(view: NarrowView): {
    ref: { error(): unknown; reload(): boolean };
    ids: ReadonlySet<string> | null | undefined;
  }[] {
    const sources: {
      ref: { error(): unknown; reload(): boolean };
      ids: ReadonlySet<string> | null | undefined;
    }[] = [];
    if (this.theoryCohort()) {
      const theory = valueOr(this.theorySummary, undefined);
      sources.push({ ref: this.theorySummary, ids: theory ? theoryIds(theory, view) : undefined });
    }
    if (view === 'integrity' && this.practicalCohort()) {
      const practical = valueOr(this.practicalSummary, undefined);
      sources.push({
        ref: this.practicalSummary,
        ids: practical ? practicalIds(practical) : undefined,
      });
    }
    return sources;
  }

  /**
   * The challenges the table narrows to while appeals or alerts are shown: those with some appealed
   * submission, or with some submission under open alerts. Undefined while a summary is read and for
   * the views that show every challenge; null when a summary cannot tell the challenges. A summary
   * that failed does not hold the other back.
   */
  readonly narrowIds = computed(() => this.idsOf(this.narrowSources()));

  /** Union of what the loaded sources tell; a source that failed does not hold the others back. */
  private idsOf(
    sources: ReturnType<CohortSubmissionsPageComponent['sourcesOf']>,
  ): ReadonlySet<string> | null | undefined {
    const loaded = sources.filter(source => source.ids !== undefined);
    const reading = sources.some(source => source.ids === undefined && !source.ref.error());
    if (reading || !loaded.length) return undefined;
    if (loaded.some(source => source.ids === null)) return null;
    return new Set(loaded.flatMap(source => [...(source.ids ?? [])]));
  }

  /**
   * How many challenges of the course a narrowing view lists, so the count on its button matches
   * the table it opens. Null while its summaries are read ("…"); every challenge when a summary
   * cannot tell them apart, as the table then shows every one.
   */
  private challengeCount(view: NarrowView): number | null {
    const challenges = this.challenges();
    const ids = this.idsOf(this.sourcesOf(view));
    if (!challenges || ids === undefined) return null;
    return ids === null
      ? challenges.length
      : challenges.filter(challenge => ids.has(challenge.challengeId)).length;
  }

  /** While the summaries that narrow the table are read, or after all failed: what to show instead. */
  readonly narrowWait = computed(() => {
    const view = this.view();
    const sources = this.narrowSources();
    if (
      (view !== 'appeals' && view !== 'integrity') ||
      !sources.length ||
      this.narrowIds() !== undefined
    ) {
      return null;
    }
    return {
      keys: VIEW_KEYS[view],
      failed: sources.every(source => !!source.ref.error()),
      retry: (): void => {
        sources.forEach(source => source.ref.reload());
      },
    };
  });

  /**
   * Submissions with open alerts in both backends: the parts each one could tell. Null while none
   * has a number yet (the button shows "…"); undefined when neither may show alerts to this account.
   */
  readonly alertTotal = computed<number | null | undefined>(() => {
    const parts: (number | null | undefined)[] = [];
    if (this.theoryCohort()) parts.push(valueOr(this.theorySummary, undefined)?.totals.openAlerts);
    if (this.practicalCohort()) {
      parts.push(valueOr(this.practicalSummary, undefined)?.totals.attemptsWithSimilarityAlert);
    }
    const numbers = parts.filter((part): part is number => typeof part === 'number');
    if (numbers.length) return numbers.reduce((sum, part) => sum + part, 0);
    // Every part answered without the permission to show alerts: there is nothing to count.
    return parts.length && parts.every(part => part === null) ? undefined : null;
  });
  readonly gradebook = inject(CohortGradesService).gradebook(() => {
    const cohortId = this.cohortId();
    return cohortId ? { cohortId } : undefined;
  });

  readonly tablePageSize = persistedPageSize(PAGE_SIZE.dense);
  readonly pageSizeOptions = PAGE_SIZE_OPTIONS.dense;
  protected readonly skeletonLines = PAGE_SIZE.list;

  /** The paginator texts in the current language: the kit defaults are Spanish. */
  readonly paginationLabels = computed<GenericTablePaginationLabels>(() => {
    this.i18n.lang();
    return {
      noun: this.i18n.t('courses.submissions.noun'),
      showingLabel: this.i18n.t('common.pagination.showing'),
      ofLabel: this.i18n.t('common.pagination.of'),
      pageSizeLabel: this.i18n.t('common.pagination.pageSize'),
      navLabel: this.i18n.t('common.pagination.nav'),
      previousLabel: this.i18n.t('common.pagination.previous'),
      nextLabel: this.i18n.t('common.pagination.next'),
      pageLabel: this.i18n.t('common.pagination.page'),
    };
  });

  readonly rangeLabel = (range: { from: number; to: number; total: number }): string =>
    this.i18n.t('courses.submissions.range', range);

  /**
   * A failed load must not throw from `value()`; the error has its own state. A failed background
   * read keeps the counts already on screen instead of replacing them with the error.
   */
  private readonly challenges = linkedSignal<
    ReturnType<typeof challengeSubmissions> | undefined,
    ReturnType<typeof challengeSubmissions> | undefined
  >({
    source: () =>
      this.gradebook.hasValue() ? challengeSubmissions(this.gradebook.value()) : undefined,
    computation: (next, previous) =>
      next ?? (this.gradebook.status() === 'error' ? previous?.value : undefined),
  });

  readonly state = computed<'loading' | 'error' | 'empty' | 'ready'>(() => {
    const challenges = this.challenges();
    if (!challenges) {
      return this.gradebook.status() === 'error' ? 'error' : 'loading';
    }
    return challenges.length ? 'ready' : 'empty';
  });

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`courses.submissions.columns.${key}`);
    return [
      { key: 'challenge', header: header('challenge'), sortable: true },
      { key: 'type', header: header('type'), sortable: true, priority: 'secondary' },
      { key: 'submitted', header: header('submitted'), sortable: true, align: 'right' },
      { key: 'passed', header: header('passed'), sortable: true, align: 'right' },
    ];
  });

  readonly actions = computed<GenericTableAction[]>(() => {
    this.i18n.lang();
    return [{ id: 'tracking', label: this.i18n.t('courses.submissions.tracking') }];
  });

  /** Text of the search field: it narrows the challenges, or the pending attempts, whichever is shown. */
  readonly search = signal('');

  private readonly searchTerm = computed(() => foldText(this.search()));

  /** Name of the search field, also its placeholder: what it looks for depends on the list shown. */
  readonly searchLabel = computed(() => {
    this.i18n.lang();
    const view = this.view();
    return this.i18n.t(
      view === 'pending' ? 'courses.submissions.queue.search' : 'courses.submissions.search',
    );
  });

  readonly tableRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const term = this.searchTerm();
    const narrow = this.narrowIds();
    return (this.challenges() ?? [])
      .filter(challenge => !narrow || narrow.has(challenge.challengeId))
      .filter(challenge => !term || foldText(challenge.title).includes(term))
      .map(challenge => ({
        id: challenge.challengeId,
        challenge: challenge.title,
        type: this.i18n.t(`courses.submissions.types.${challenge.contentType ?? 'unknown'}`),
        submitted: challenge.submitted,
        passed: challenge.passed,
      }));
  });

  // ---- Pending corrections: every delivered attempt that waits for a professor ----
  private readonly pendingService = inject(PendingCorrectionsService);
  private readonly queue = inject(PendingCorrectionQueue);
  private readonly regional = inject(RegionalFormatService);

  /** Whether the table lists the attempts waiting for a correction instead of the challenges. */
  readonly showPending = computed(() => this.view() === 'pending');

  /** The buttons that swap the challenges for one kind of submission, each with its count. */
  readonly filters = computed(() => {
    const filters: { view: SubmissionsView; label: string; count: number | null }[] = [
      { view: 'pending', label: 'courses.submissions.queue.show', count: this.pendingTotal() },
    ];
    // Without the capability there is no course to count in: no request, no button.
    if (this.theoryCohort()) {
      filters.push({
        view: 'appeals',
        label: `${VIEW_KEYS.appeals}.show`,
        count: this.challengeCount('appeals'),
      });
    }
    const alerts = this.alertTotal();
    if (alerts !== undefined && (this.theoryCohort() || this.practicalCohort())) {
      filters.push({
        view: 'integrity',
        label: `${VIEW_KEYS.integrity}.show`,
        count: this.challengeCount('integrity'),
      });
    }
    return filters;
  });

  readonly pendingTotal = computed(() =>
    (this.challenges() ?? []).reduce((sum, challenge) => sum + challenge.pendingCorrection, 0),
  );

  /**
   * The course's challenges and students. Every challenge is in scope, not only those pending at
   * the last count, so a delivery to another challenge joins the list on the next read.
   */
  private readonly pendingScope = computed<PendingScope | undefined>(() => {
    const cohortId = this.cohortId();
    const snapshot = this.gradebook.hasValue() ? this.gradebook.value() : undefined;
    if (!cohortId || !snapshot) return undefined;
    return {
      cohortId,
      challenges: (this.challenges() ?? []).map(challenge => ({
        challengeId: challenge.challengeId,
        title: challenge.title,
        contentType: challenge.contentType,
      })),
      students: new Map(snapshot.students.map(student => [student.userId, student.fullName])),
    };
  });

  readonly pendingList = rxResource({
    params: () => ({ scope: this.showPending() ? this.pendingScope() : undefined }),
    stream: ({ params }) => (params.scope ? this.pendingService.load(params.scope) : of(undefined)),
  });

  /** The last list read keeps showing while a background read runs or fails. */
  readonly pendingResult = linkedSignal<
    PendingCorrectionsResult | undefined,
    PendingCorrectionsResult | undefined
  >({
    source: () => (this.pendingList.hasValue() ? this.pendingList.value() : undefined),
    computation: (next, previous) => next ?? (this.showPending() ? previous?.value : undefined),
  });

  /**
   * Students deliver while a professor keeps this page open: the counts and the pending list are read
   * again in the background, keeping what is on screen, and at once when the tab is shown again.
   */
  private readonly keepFresh = pollEvery(
    () => {
      if (this.showPending()) {
        this.pendingList.reload();
      } else {
        this.gradebook.reload();
      }
      // The summaries of appeals and alerts are not polled: they change seldom and are read when the
      // page opens. The pending count stays the gradebook's, the same source as the pending list.
    },
    {
      intervalMs: SUBMISSIONS_REFRESH_MS,
      isBusy: () => this.gradebook.isLoading() || this.pendingList.isLoading(),
    },
  );

  readonly pendingColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`courses.submissions.queue.columns.${key}`);
    return [
      { key: 'student', header: header('student'), sortable: true },
      { key: 'challenge', header: header('challenge'), sortable: true },
      { key: 'type', header: header('type'), sortable: true, priority: 'secondary' },
      { key: 'delivered', header: header('delivered'), sortable: true, align: 'right' },
    ];
  });

  readonly pendingActions = computed<GenericTableAction[]>(() => {
    this.i18n.lang();
    return [{ id: 'correct', label: this.i18n.t('courses.submissions.queue.correct') }];
  });

  readonly pendingPaginationLabels = computed<GenericTablePaginationLabels>(() => ({
    ...this.paginationLabels(),
    noun: this.i18n.t('courses.submissions.queue.noun'),
  }));

  readonly pendingRangeLabel = (range: { from: number; to: number; total: number }): string =>
    this.i18n.t('courses.submissions.queue.range', range);

  readonly pendingRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const term = this.searchTerm();
    const items = (this.pendingResult()?.items ?? []).filter(
      item =>
        !term ||
        foldText(item.studentName).includes(term) ||
        foldText(item.challengeTitle).includes(term),
    );
    return items.map(item => {
      const date = item.submittedAt ? new Date(item.submittedAt) : null;
      return {
        id: item.attemptId,
        student: item.studentName,
        challenge: item.challengeTitle,
        type: this.i18n.t(`courses.submissions.types.${item.contentType ?? 'unknown'}`),
        delivered: date && !Number.isNaN(date.getTime()) ? this.regional.dateTime(date) : '—',
      };
    });
  });

  togglePending(): void {
    this.toggleView('pending');
  }

  /** Shows one kind of submission in place of the challenges, or the challenges again. */
  toggleView(view: SubmissionsView): void {
    this.search.set('');
    const next = this.view() === view ? 'challenges' : view;
    this.view.set(next);
    // Narrowing reads the summaries again, so a button pressed later still filters by fresh counts.
    if (next === 'appeals' || next === 'integrity') {
      if (this.theoryCohort()) this.theorySummary.reload();
      if (next === 'integrity' && this.practicalCohort()) this.practicalSummary.reload();
    }
  }

  /**
   * Opens the attempt to correct and keeps the whole list as the queue, so the review screen can
   * move to the previous and next pending ones.
   */
  startQueue(row: GenericTableRow): void {
    const scope = this.pendingScope();
    const items: readonly PendingCorrection[] = this.pendingResult()?.items ?? [];
    const chosen = items.find(item => item.attemptId === String(row['id']));
    if (!scope || !chosen) return;
    this.queue.start(scope, items);
    void this.router.navigate(pendingReviewCommands(chosen), {
      queryParams: { cohortId: scope.cohortId },
      state: { studentName: chosen.studentName },
    });
  }

  open(row: GenericTableRow): void {
    const cohortId = this.cohortId();
    if (cohortId) {
      void this.router.navigate(['/challenges', String(row['id']), 'tracking'], {
        queryParams: { cohortId },
      });
    }
  }
}
