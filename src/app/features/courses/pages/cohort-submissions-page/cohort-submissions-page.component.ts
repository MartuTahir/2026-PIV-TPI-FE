import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

import { of } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  type GenericTableAction,
  type GenericTableColumn,
  type GenericTablePaginationLabels,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
  lastPageIndex,
  persistedPageSize,
} from '../../../../core/pagination';
import { ResourceInvalidationService } from '../../../../core/realtime/resource-invalidation.service';
import { debouncedSearch } from '../../../../core/utils/debounced-search';
import { foldText } from '../../../../core/utils/fold-text';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { ListFilterBarComponent } from '../../../../shared/ui/list-filter-bar/list-filter-bar.component';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGradesService } from '../../data-access/cohort-grades.service';
import { challengeSubmissions } from '../../data-access/cohort-grades.view';
import { PendingCorrectionQueue } from '../../data-access/pending-correction-queue';
import {
  MIN_STUDENT_SEARCH_LENGTH,
  PendingCorrectionsService,
  PendingQueuePage,
  PendingQueueQuery,
  PendingQueueSort,
  PendingScope,
  pendingReviewCommands,
} from '../../data-access/pending-corrections.service';

/** What the search text means for the pending queue, once it is resolved against the course. */
type PendingFilter =
  | {
      kind: 'ready';
      challengeIds: string[];
      studentIds: string[];
      matchAny: boolean;
    }
  | { kind: 'refine' }
  | { kind: 'none' };

const sameQuery = (a: PendingQueueQuery | undefined, b: PendingQueueQuery | undefined): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * "Entregas" of a course: one row per challenge with how many students submitted, passed and wait for
 * a correction, the most pending first, and the way into the submission tracking of each one. The
 * counts come from the same gradebook the grades tab reads, so they always agree with it. The
 * pending view lists the attempts that wait for a correction one server page at a time, and both
 * views read again when the engine says the course's attempts changed.
 */
@Component({
  selector: 'app-cohort-submissions-page',
  imports: [
    AnnouncePaginationDirective,
    ErrorStateComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    ListFilterBarComponent,
    PageComponent,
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
            <div class="table-area">
              <app-list-filter-bar
                [label]="'courses.submissions.filters.bar' | t"
                [activeCount]="search().trim() ? 1 : 0"
                [total]="barTotal()"
                (cleared)="clearSearch()"
              >
                <generic-search-field
                  search
                  size="sm"
                  [(value)]="search"
                  [placeholder]="searchLabel()"
                  [label]="searchLabel()"
                  [clearLabel]="'courses.submissions.clearSearch' | t"
                  (keydown.enter)="applySearchNow()"
                />
                @if (showPending()) {
                  <generic-select
                    end
                    class="sort"
                    variant="listbox"
                    [ariaLabel]="'courses.submissions.queue.sort.label' | t"
                    [options]="sortOptions()"
                    [value]="pendingSort()"
                    (valueChange)="setPendingSort($event)"
                  />
                }
                <generic-button
                  end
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
              </app-list-filter-bar>
              @if (showPending()) {
                @if (isPendingPageError()) {
                  <generic-callout
                    tone="danger"
                    [title]="'courses.submissions.queue.error.title' | t"
                  >
                    <p>{{ 'courses.submissions.queue.error.description' | t }}</p>
                    <generic-button variant="secondary" size="sm" (click)="pendingList.reload()">
                      {{ 'common.actions.retry' | t }}
                    </generic-button>
                  </generic-callout>
                }
                <div
                  class="results"
                  #results
                  tabindex="-1"
                  [attr.aria-busy]="isPendingRefreshing()"
                >
                  @switch (pendingState()) {
                    @case ('refine') {
                      <generic-callout tone="info">
                        <p>{{ 'courses.submissions.queue.refine' | t }}</p>
                      </generic-callout>
                    }
                    @case ('loading') {
                      <generic-skeleton variant="text" [lines]="skeletonLines" />
                    }
                    @case ('error') {
                      <!-- ui-review: [title] is an input of app-error-state, not a native title attribute -->
                      <app-error-state
                        [title]="'courses.submissions.queue.error.title' | t"
                        [description]="'courses.submissions.queue.error.description' | t"
                        [retryLabel]="'common.actions.retry' | t"
                        (retry)="pendingList.reload()"
                      />
                    }
                    @default {
                      <generic-table
                        [caption]="'courses.submissions.queue.caption' | t"
                        [searchable]="false"
                        [columns]="pendingColumns()"
                        [rows]="pendingRows()"
                        rowKey="id"
                        [pageSize]="pendingRows().length || 1"
                        [emptyMessage]="pendingEmptyMessage()"
                        [actions]="pendingActions()"
                        [actionsHeader]="'courses.submissions.actions' | t"
                        actionsMode="buttons"
                        (actionClick)="startQueue($event.row)"
                        (rowClick)="startQueue($event)"
                      />
                    }
                  }
                </div>
                @if (pendingShownTotal() > pageSizeOptions[0]) {
                  <div class="pagination">
                    <generic-pagination
                      appAnnouncePagination
                      [page]="pendingPage()"
                      [pageSize]="tablePageSize()"
                      [pageSizeOptions]="pageSizeOptions"
                      allowCustomPageSize
                      [total]="pendingShownTotal()"
                      [noun]="'courses.submissions.queue.noun' | t"
                      [showingLabel]="'common.pagination.showing' | t"
                      [ofLabel]="'common.pagination.of' | t"
                      [pageSizeLabel]="'common.pagination.pageSize' | t"
                      [navLabel]="'common.pagination.nav' | t"
                      [previousLabel]="'common.pagination.previous' | t"
                      [nextLabel]="'common.pagination.next' | t"
                      [pageLabel]="'common.pagination.page' | t"
                      (pageChange)="onPendingPageChange($event)"
                      (pageSizeChange)="onPendingPageSizeChange($event)"
                    />
                  </div>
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
    .results {
      min-width: 0;
    }
    .pagination {
      display: block;
      width: 100%;
    }
    .sort {
      min-width: 12rem;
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
    ];
  });

  readonly actions = computed<GenericTableAction[]>(() => {
    this.i18n.lang();
    return [{ id: 'tracking', label: this.i18n.t('courses.submissions.tracking') }];
  });

  /**
   * Search of the page: it narrows the challenges at once, and the pending queue on the server once
   * the typing pauses (or Enter is pressed).
   */
  private readonly searchBox = debouncedSearch();

  /** Text of the search field: it narrows the challenges, or the pending attempts, whichever is shown. */
  readonly search = this.searchBox.text;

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
      }));
  });

  // ---- Pending corrections: every delivered attempt that waits for a professor ----
  private readonly pendingService = inject(PendingCorrectionsService);
  private readonly queue = inject(PendingCorrectionQueue);
  private readonly regional = inject(RegionalFormatService);
  private readonly results = viewChild<ElementRef<HTMLElement>>('results');

  /** Whether the table lists the attempts waiting for a correction instead of the challenges. */
  readonly showPending = signal(false);

  readonly pendingSort = signal<PendingQueueSort>('submitted_at_asc');

  /** Zero-based page of the queue; a new search, sort, page size or list starts over at the first. */
  readonly pendingPage = linkedSignal<unknown, number>({
    source: () => ({
      term: this.searchBox.applied(),
      sort: this.pendingSort(),
      size: this.tablePageSize(),
      cohortId: this.cohortId(),
      shown: this.showPending(),
    }),
    computation: () => 0,
  });

  /** How many attempts wait in the whole course: the pending button and the empty view read it. */
  readonly pendingCount = rxResource({
    params: () => ({ cohortId: this.cohortId() }),
    stream: ({ params }) =>
      params.cohortId ? this.pendingService.count(params.cohortId) : of(undefined),
  });

  /** The last count read keeps showing while a background read runs or fails. */
  readonly pendingTotal = linkedSignal<number | undefined, number>({
    source: () => (this.pendingCount.hasValue() ? this.pendingCount.value() : undefined),
    computation: (next, previous) => next ?? previous?.value ?? 0,
  });

  /** The students a search of three or more characters matches; shorter texts never look for people. */
  private readonly studentLookup = rxResource({
    params: () => {
      const cohortId = this.cohortId();
      const term = this.searchBox.applied();
      return this.showPending() && cohortId && term.length >= MIN_STUDENT_SEARCH_LENGTH
        ? { cohortId, term }
        : undefined;
    },
    stream: ({ params }) =>
      params ? this.pendingService.searchStudents(params.cohortId, params.term) : of(undefined),
  });

  /** Names of the students of the course, already read with the gradebook or by the search. */
  private readonly knownNames = computed<ReadonlyMap<string, string>>(() => {
    const names = new Map<string, string>();
    if (this.gradebook.hasValue()) {
      for (const student of this.gradebook.value()?.students ?? []) {
        names.set(student.userId, student.fullName);
      }
    }
    if (this.studentLookup.hasValue()) {
      for (const [id, name] of this.studentLookup.value()?.students ?? []) names.set(id, name);
    }
    return names;
  });

  /**
   * The course's challenges and the names known. Every challenge is in scope, not only those pending
   * at the last count, so a delivery to another challenge joins the list on the next read.
   */
  private readonly pendingScope = computed<PendingScope | undefined>(() => {
    const cohortId = this.cohortId();
    const challenges = this.challenges();
    if (!cohortId || !challenges) return undefined;
    return {
      cohortId,
      challenges: challenges.map(challenge => ({
        challengeId: challenge.challengeId,
        title: challenge.title,
        contentType: challenge.contentType,
      })),
      students: this.knownNames(),
    };
  });

  /**
   * What the search text asks of the queue. Text that matches a challenge title narrows by those
   * challenges; text of three or more characters also narrows by the students it matches (the server
   * keeps the attempts that match either). More than a hundred students asks to refine the search
   * and sends nothing.
   */
  private readonly pendingFilter = computed<PendingFilter>(() => {
    const term = this.searchBox.applied();
    if (!term) return { kind: 'ready', challengeIds: [], studentIds: [], matchAny: false };
    const folded = foldText(term);
    const challengeIds = (this.challenges() ?? [])
      .filter(challenge => foldText(challenge.title).includes(folded))
      .map(challenge => challenge.challengeId);
    let studentIds: string[] = [];
    if (term.length >= MIN_STUDENT_SEARCH_LENGTH) {
      const found = this.studentLookup.hasValue() ? this.studentLookup.value() : undefined;
      if (found?.tooBroad) return { kind: 'refine' };
      studentIds = found ? [...found.students.keys()] : [];
    }
    if (!challengeIds.length && !studentIds.length) return { kind: 'none' };
    return {
      kind: 'ready',
      challengeIds,
      studentIds,
      matchAny: challengeIds.length > 0 && studentIds.length > 0,
    };
  });

  /** The page of the queue to read; undefined while the view is hidden or nothing is to be asked. */
  private readonly pendingQuery = computed<PendingQueueQuery | undefined>(
    () => {
      const cohortId = this.cohortId();
      const filter = this.pendingFilter();
      if (!this.showPending() || !cohortId || !this.pendingScope() || filter.kind !== 'ready') {
        return undefined;
      }
      // A search that looks for students waits for them: asking earlier would read the wrong page.
      if (this.studentLookup.isLoading()) return undefined;
      return {
        cohortId,
        page: this.pendingPage(),
        size: this.tablePageSize(),
        sort: this.pendingSort(),
        challengeIds: filter.challengeIds,
        studentIds: filter.studentIds,
        matchAny: filter.matchAny,
      };
    },
    { equal: sameQuery },
  );

  readonly pendingList = rxResource({
    params: () => ({ query: this.pendingQuery() }),
    stream: ({ params }) => {
      const scope = this.pendingScope();
      return params.query && scope ? this.pendingService.page(params.query, scope) : of(undefined);
    },
  });

  /** The last page read keeps showing while a background read runs or fails. */
  readonly pendingResult = linkedSignal<PendingQueuePage | undefined, PendingQueuePage | undefined>(
    {
      source: () => (this.pendingList.hasValue() ? this.pendingList.value() : undefined),
      computation: (next, previous) => next ?? (this.showPending() ? previous?.value : undefined),
    },
  );

  /** The page on screen: none while the search asks nothing of the queue. */
  private readonly pendingShown = computed(() =>
    this.pendingFilter().kind === 'ready' ? this.pendingResult() : undefined,
  );

  /** Attempts of the queue under the search, for the paginator and the result count. */
  readonly pendingShownTotal = computed(() => this.pendingShown()?.total ?? 0);

  /** Result count of the filter bar; unknown (hidden) while the first page loads. */
  readonly barTotal = computed<number | null>(() => {
    if (!this.showPending()) return null;
    const kind = this.pendingFilter().kind;
    if (kind === 'refine') return null;
    if (kind === 'none') return 0;
    return this.pendingShown()?.total ?? null;
  });

  readonly pendingState = computed<'refine' | 'loading' | 'error' | 'ready'>(() => {
    const kind = this.pendingFilter().kind;
    if (kind === 'refine') return 'refine';
    if (kind === 'none') return 'ready';
    if (this.pendingShown()) return 'ready';
    return this.pendingList.status() === 'error' ? 'error' : 'loading';
  });

  /**
   * A read nobody asked for: the push of the engine, or a reconnection. It must not mark the results
   * busy (a screen reader would announce it) nor flash an error over the page on screen.
   */
  private readonly backgroundRead = signal(false);
  private readonly silentFailure = signal(false);
  private readonly shouldFocusResultsAfterLoad = signal(false);

  private readonly endBackgroundRead = effect(() => {
    const loading = this.pendingList.isLoading();
    const failed = this.pendingList.status() === 'error';
    untracked(() => {
      if (loading) {
        if (!this.backgroundRead()) this.silentFailure.set(false);
        return;
      }
      this.silentFailure.set(failed && this.backgroundRead());
      this.backgroundRead.set(false);
    });
  });

  readonly isPendingRefreshing = computed(
    () => this.pendingList.isLoading() && !!this.pendingShown() && !this.backgroundRead(),
  );

  readonly isPendingPageError = computed(
    () => this.pendingList.status() === 'error' && !!this.pendingShown() && !this.silentFailure(),
  );

  /**
   * Starts the walk of the page and reads again when the engine reports a change in the course:
   * the same page, with the same search and sort, since they live in signals.
   */
  private readonly watching = inject(ResourceInvalidationService).watch(
    'course-attempts',
    () => {
      const courseId = this.cohortId();
      return courseId ? { courseId } : null;
    },
    () => this.reloadAfterChange(),
  );

  readonly pendingColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`courses.submissions.queue.columns.${key}`);
    return [
      { key: 'student', header: header('student') },
      { key: 'challenge', header: header('challenge') },
      { key: 'type', header: header('type'), priority: 'secondary' },
      { key: 'delivered', header: header('delivered'), align: 'right' },
    ];
  });

  readonly pendingActions = computed<GenericTableAction[]>(() => {
    this.i18n.lang();
    return [{ id: 'correct', label: this.i18n.t('courses.submissions.queue.correct') }];
  });

  readonly sortOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'submitted_at_asc', label: this.i18n.t('courses.submissions.queue.sort.oldest') },
      { value: 'submitted_at_desc', label: this.i18n.t('courses.submissions.queue.sort.newest') },
    ];
  });

  readonly pendingEmptyMessage = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      this.searchBox.applied()
        ? 'courses.submissions.queue.noMatch'
        : 'courses.submissions.queue.empty',
    );
  });

  readonly pendingRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (this.pendingShown()?.items ?? []).map(item => {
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

  constructor() {
    // The page that was asked for may be gone by the time the answer arrives (attempts corrected
    // meanwhile): an empty page of a queue that still has attempts moves to the last one.
    effect(() => {
      const result = this.pendingList.hasValue() ? this.pendingList.value() : undefined;
      if (!result) return;
      untracked(() => {
        const page = this.pendingPage();
        if (result.items.length === 0 && result.total > 0 && page > 0) {
          this.pendingPage.set(lastPageIndex(result.total, this.tablePageSize()));
          return;
        }
        if (this.shouldFocusResultsAfterLoad()) {
          this.shouldFocusResultsAfterLoad.set(false);
          this.results()?.nativeElement.focus();
        }
      });
    });
  }

  togglePending(): void {
    this.searchBox.clear();
    this.showPending.update(on => !on);
  }

  clearSearch(): void {
    this.searchBox.clear();
  }

  /** Enter applies the search without waiting for the typing to pause. */
  applySearchNow(): void {
    this.searchBox.applyNow();
  }

  setPendingSort(value: string): void {
    if (value === 'submitted_at_asc' || value === 'submitted_at_desc') {
      this.pendingSort.set(value);
    }
  }

  onPendingPageChange(page: number): void {
    this.shouldFocusResultsAfterLoad.set(true);
    this.pendingPage.set(page);
  }

  onPendingPageSizeChange(size: number): void {
    this.shouldFocusResultsAfterLoad.set(true);
    this.tablePageSize.set(size);
  }

  /** Reads the lists again keeping what is on screen: the engine reported a change in the course. */
  private reloadAfterChange(): void {
    this.pendingCount.reload();
    if (this.showPending()) {
      this.backgroundRead.set(true);
      this.pendingList.reload();
    } else {
      this.gradebook.reload();
    }
  }

  /**
   * Opens the attempt to correct and keeps the page of the queue it belongs to as the walk, so the
   * review screen can move to the previous and next pending ones, across pages.
   */
  startQueue(row: GenericTableRow): void {
    const scope = this.pendingScope();
    const query = this.pendingQuery();
    const page = this.pendingShown();
    const chosen = page?.items.find(item => item.attemptId === String(row['id']));
    if (!scope || !query || !page || !chosen) return;
    this.queue.start(scope, query, page.items, page.total);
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
