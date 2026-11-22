import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';

import { catchError, of } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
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
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PAGE_SIZE, PAGE_SIZE_OPTIONS, persistedPageSize } from '../../../../core/pagination';
import { foldText } from '../../../../core/utils/fold-text';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { pollEvery } from '../../../../core/utils/poll-every';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { CohortRetestEntry } from '../../../challenges/practical-challenges/retest/data-access/challenge-retest.models';
import { ChallengeRetestService } from '../../../challenges/practical-challenges/retest/data-access/challenge-retest.service';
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

/** Deliveries arrive while the page stays open: counts and the pending list are read again this often. */
const SUBMISSIONS_REFRESH_MS = 30_000;

/** A retest that runs is read this often, so its progress moves on screen without a reload. */
const RETEST_REFRESH_MS = 5_000;

/** What the retest column says about a challenge, in the order the professor lives it. */
type RetestLabelKind = 'outdated' | 'running' | 'awaitingAi' | 'ready';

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
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericSearchField,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    PageComponent,
    RouterLink,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page
      [title]="'courses.submissions.title' | t"
      [subtitle]="'courses.submissions.description' | t"
      [backLink]="gradesLink()"
      [backLabel]="'courses.routes.grades.title' | t"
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
                <generic-button
                  variant="secondary"
                  size="sm"
                  [disabled]="!showPending() && pendingTotal() === 0"
                  (click)="togglePending()"
                >
                  {{
                    showPending()
                      ? ('courses.submissions.queue.showAll' | t)
                      : ('courses.submissions.queue.show' | t: { count: pendingTotal() })
                  }}
                </generic-button>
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
                  <ng-template genericTableCell="retest" let-row>
                    @switch (row['retestKind']) {
                      @case ('outdated') {
                        <a
                          genericButton
                          variant="link"
                          size="sm"
                          [routerLink]="['/challenges', 'practical', 'retest', row['id']]"
                          (click)="$event.stopPropagation()"
                        >
                          {{ row['retest'] }}
                        </a>
                      }
                      @case ('running') {
                        <a
                          genericButton
                          variant="link"
                          size="sm"
                          [routerLink]="['/challenges', 'practical', 'retest', row['id']]"
                          [queryParams]="{ batch: row['retestBatch'] }"
                          (click)="$event.stopPropagation()"
                        >
                          {{ row['retest'] }}
                        </a>
                      }
                      @case ('ready') {
                        <a
                          genericButton
                          variant="link"
                          size="sm"
                          [routerLink]="['/challenges', 'practical', 'retest', row['id']]"
                          [queryParams]="{ batch: row['retestBatch'] }"
                          (click)="$event.stopPropagation()"
                        >
                          {{ row['retest'] }}
                        </a>
                      }
                      @case ('awaitingAi') {
                        <generic-badge tone="neutral" appearance="outline" size="sm">
                          {{ row['retest'] }}
                        </generic-badge>
                      }
                    }
                  </ng-template>
                  <ng-template genericTableCell="pending" let-row>
                    <generic-badge
                      [tone]="pendingTone(row)"
                      [appearance]="row['pending'] ? 'soft' : 'outline'"
                      size="sm"
                    >
                      {{ row['pending'] }}
                    </generic-badge>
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

  readonly cohortId = computed(() => this.facade.cohort()?.id);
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
   * Back goes to the grades tab, where the submissions page is opened from: the parent crumb is the
   * course, because the course routes are siblings.
   */
  readonly gradesLink = computed(() => {
    const cohortId = this.cohortId();
    return cohortId ? '/courses/' + encodeURIComponent(cohortId) + '/grades' : undefined;
  });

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
      { key: 'pending', header: header('pending'), sortable: true, align: 'right' },
      { key: 'retest', header: header('retest'), priority: 'secondary' },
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
    return this.i18n.t(
      this.showPending() ? 'courses.submissions.queue.search' : 'courses.submissions.search',
    );
  });

  readonly tableRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const term = this.searchTerm();
    return (this.challenges() ?? [])
      .filter(challenge => !term || foldText(challenge.title).includes(term))
      .map(challenge => ({
        id: challenge.challengeId,
        challenge: challenge.title,
        type: this.i18n.t(`courses.submissions.types.${challenge.contentType ?? 'unknown'}`),
        submitted: challenge.submitted,
        passed: challenge.passed,
        pending: challenge.pendingCorrection,
        ...this.retestCell(challenge.challengeId),
      }));
  });

  // ---- Retest: what each challenge says about the attempts graded with an older revision ----
  private readonly retestService = inject(ChallengeRetestService);
  private readonly permissions = inject(PermissionsService);

  /**
   * One read of the retest overview of the course, for the professors who may retest. Without the feature or the
   * access the backend answers 404: that is no error to show, the column just stays empty.
   */
  private readonly retestOverview = rxResource({
    params: () => {
      const cohortId = this.cohortId();
      return cohortId && this.permissions.can('retestAttempts') ? cohortId : undefined;
    },
    stream: ({ params }) =>
      // error-toast-exempt: the label is an aid; a failed read leaves the list without it.
      this.retestService.cohortOverview(params).pipe(catchError(() => of({ challenges: [] }))),
  });

  /** The overview by challenge; the last read keeps showing while a background read runs. */
  private readonly retestByChallenge = computed<ReadonlyMap<string, CohortRetestEntry>>(() => {
    const overview = this.retestOverview.hasValue() ? this.retestOverview.value() : undefined;
    return new Map((overview?.challenges ?? []).map(entry => [entry.challengeId, entry]));
  });

  /** Whether some batch still moves by itself, which is what the 5 seconds refresh is for. */
  private readonly retestRunning = computed(() =>
    [...this.retestByChallenge().values()].some(
      entry => entry.openBatchPhase === 'RUNNING' || entry.openBatchPhase === 'AWAITING_AI',
    ),
  );

  /** Reads the overview again while a batch runs; the poll ends with the page. */
  private readonly keepRetestFresh = pollEvery(
    () => {
      if (this.retestRunning()) this.retestOverview.reload();
    },
    { intervalMs: RETEST_REFRESH_MS, isBusy: () => this.retestOverview.isLoading() },
  );

  /**
   * The label of the retest column of a challenge. An open batch says where it stands; otherwise the attempts
   * with an older revision say how many they are. Nothing at all when there is nothing to say.
   * @param challengeId the challenge of the row
   * @returns the text, its kind (which decides the link) and the batch to open
   */
  private retestCell(challengeId: string): {
    retest: string;
    retestKind: RetestLabelKind | null;
    retestBatch: string | null;
  } {
    const entry = this.retestByChallenge().get(challengeId);
    const none = { retest: '', retestKind: null, retestBatch: null };
    if (!entry) return none;
    const batch = entry.openBatchId;
    const t = (key: string, params?: Record<string, string | number>): string =>
      this.i18n.t(`courses.submissions.retest.${key}`, params);
    switch (entry.openBatchPhase) {
      case 'RUNNING':
        return {
          retest: t('running', { done: entry.done, total: entry.total }),
          retestKind: 'running',
          retestBatch: batch,
        };
      case 'AWAITING_AI':
        return { retest: t('awaitingAi'), retestKind: 'awaitingAi', retestBatch: batch };
      case 'READY':
        return { retest: t('ready'), retestKind: 'ready', retestBatch: batch };
      default:
        return entry.outdated > 0
          ? {
              retest: t('outdated', { count: entry.outdated }),
              retestKind: 'outdated',
              retestBatch: null,
            }
          : none;
    }
  }

  // ---- Pending corrections: every delivered attempt that waits for a professor ----
  private readonly pendingService = inject(PendingCorrectionsService);
  private readonly queue = inject(PendingCorrectionQueue);
  private readonly regional = inject(RegionalFormatService);

  /** Whether the table lists the attempts waiting for a correction instead of the challenges. */
  readonly showPending = signal(false);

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
    this.search.set('');
    this.showPending.update(on => !on);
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

  /** Pending corrections call for attention; none at all stays quiet. */
  pendingTone(row: GenericTableRow): 'gold' | 'neutral' {
    return row['pending'] ? 'gold' : 'neutral';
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
