import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { forkJoin, map, of } from 'rxjs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericEmptyState,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTitle,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { skipErrorToast } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { httpStatusOf } from '../../../../core/models/problem-details.model';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { RoadmapReturnContext } from '../../data-access/roadmap-return-context';

import {
  ATTEMPT_STATUSES,
  AttemptStatus,
  MyAttemptsQuery,
  myAttemptAction,
  myAttemptState,
} from '../../data-access/my-attempts.models';
import { MyAttemptsService } from '../../data-access/my-attempts.service';
import {
  AttemptLifeOutcomeService,
  LIST_LIFE_OUTCOME_OPTIONS,
} from '../../data-access/attempt-life-outcome.service';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CHALLENGES_HELP_TOPICS } from '../../help-topics';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
import {
  buildPageSizeOptions,
  readConfiguredDefaultPageSize,
} from '../../../../core/utils/persisted-page-size.util';
import {
  persistViewMode,
  readPersistedViewMode,
} from '../../../../core/utils/persisted-view-mode.util';

const VIEW_KEY = 'tpi.view.challenges.myAttempts';

/** Own history across challenges. Defaults to list for comparing dates, statuses and grades. */
@Component({
  selector: 'app-my-attempts-page',
  imports: [
    PageComponent,
    AnnouncePaginationDirective,
    RouterLink,
    TPipe,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericEmptyState,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericTitle,
    GenericViewToggle,
    HelpHintComponent,
  ],
  templateUrl: './my-attempts-page.component.html',
  providers: [RoadmapReturnContext],
  styleUrl: './my-attempts-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyAttemptsPageComponent {
  readonly roadmapReturn = inject(RoadmapReturnContext);
  private readonly breadcrumbs = inject(BreadcrumbService);
  protected readonly help = CHALLENGES_HELP_TOPICS;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(MyAttemptsService);
  private readonly lifeOutcomes = inject(AttemptLifeOutcomeService);
  private readonly regionalFormat = inject(RegionalFormatService);
  readonly i18n = inject(I18nPort);
  private readonly params = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  readonly searchQuery = linkedSignal<string, string>({
    source: () => (this.params().get('search') ?? '').slice(0, 120),
    computation: source => source,
  });

  readonly appliedSearchQuery = linkedSignal<string, string>({
    source: () => (this.params().get('search') ?? '').slice(0, 120),
    computation: source => source,
  });

  readonly mode = signal<ViewMode>(readPersistedViewMode(VIEW_KEY, 'list'));
  readonly query = computed<MyAttemptsQuery>(() => {
    const params = this.params();
    const status = params.get('status') ?? '';
    const type = params.get('type');
    const page = Number(params.get('page') ?? 0);
    const defaultSize = readConfiguredDefaultPageSize() ?? 12;
    const size = Number(params.get('size') ?? defaultSize);
    return {
      page: Number.isSafeInteger(page) && page >= 0 ? page : 0,
      size: [10, 12, 20].includes(size) || size === defaultSize ? size : defaultSize,
      search: this.appliedSearchQuery(),
      status: ATTEMPT_STATUSES.includes(status as AttemptStatus) ? (status as AttemptStatus) : '',
      type: type === 'THEORETICAL' || type === 'PRACTICAL' ? type : '',
    };
  });
  readonly pageSizeOptions = computed(() => buildPageSizeOptions([10, 12, 20], this.query().size));
  // The page shows a failed read in its own error state.
  readonly resource = this.service.resource(this.query, () => skipErrorToast());
  readonly cohorts = inject(CoursesService).getMyCohortsResource(undefined, undefined, () => 100);
  readonly filtered = computed(
    () => !!(this.query().search || this.query().status || this.query().type),
  );
  readonly isAuthError = computed(() => {
    const status = httpStatusOf(this.resource.error());
    if (status === 401 || status === 403) return true;
    const err = this.resource.error() as
      { slug?: string; cause?: { slug?: string } } | null | undefined;
    const slug = err?.slug ?? err?.cause?.slug;
    return slug === 'access-denied' || slug === 'not-authenticated';
  });
  readonly snapshot = computed(() =>
    this.resource.hasValue() ? this.resource.value() : undefined,
  );
  private readonly confirmedResults = rxResource({
    params: () =>
      (this.snapshot()?.data ?? []).filter(attempt => attempt.detail.status === 'COMPLETED'),
    stream: ({ params }) =>
      params.length
        ? forkJoin(
            params.map(attempt =>
              this.lifeOutcomes
                .resolve(attempt.detail.attemptId, LIST_LIFE_OUTCOME_OPTIONS)
                .pipe(
                  map(outcome => (outcome.kind === 'confirmed' ? attempt.detail.attemptId : null)),
                ),
            ),
          )
        : of([]),
  });
  readonly total = computed(() => this.snapshot()?.pagination.totalItems ?? 0);
  readonly outOfRange = computed(() => this.total() > 0 && this.snapshot()?.data.length === 0);
  readonly statusOptions = computed(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t('myAttempts.allStatuses') },
      ...ATTEMPT_STATUSES.map(value => ({
        value,
        label: this.i18n.t(`myAttempts.statuses.${value}`),
      })),
    ];
  });
  readonly typeOptions = computed(() => {
    this.i18n.lang();
    return ['', 'THEORETICAL', 'PRACTICAL'].map(value => ({
      value,
      label: this.i18n.t(value ? `myAttempts.types.${value}` : 'myAttempts.allTypes'),
    }));
  });
  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return ['title', 'course', 'type', 'number', 'date', 'status', 'score', 'action'].map(key => ({
      key,
      header: this.i18n.t(`myAttempts.columns.${key}`),
    }));
  });
  readonly rows = computed<GenericTableRow[]>(() => {
    const courses = new Map(
      (this.cohorts.hasValue() ? this.cohorts.value().content : []).map(cohort => [
        cohort.id,
        cohortDisplayName(cohort),
      ]),
    );
    return (this.snapshot()?.data ?? []).map(attempt => {
      const detail = attempt.detail;
      const confirmed =
        !this.confirmedResults.isLoading() &&
        (this.confirmedResults.hasValue() ? this.confirmedResults.value() : []).includes(
          detail.attemptId,
        );
      const action = myAttemptAction(attempt);
      const date = detail.startedAt ? new Date(detail.startedAt) : null;
      return {
        id: detail.attemptId,
        title: attempt.title ?? this.i18n.t('myAttempts.unknownTitle'),
        // Never the raw course id: a course missing from the student's cohorts gets a label.
        course: courses.get(attempt.courseId) ?? this.i18n.t('myAttempts.unknownCourse'),
        type: this.i18n.t(`myAttempts.types.${attempt.type ?? 'unknown'}`),
        number: detail.attemptNumber ?? this.i18n.t('myAttempts.notAvailable'),
        date:
          date && !Number.isNaN(date.getTime())
            ? this.regionalFormat.dateTime(date)
            : this.i18n.t('myAttempts.notAvailable'),
        status: this.i18n.t(
          `submissionTracking.states.${!confirmed && detail.status === 'COMPLETED' ? 'completed' : myAttemptState(attempt)}`,
        ),
        score:
          !confirmed || detail.effectiveScore === null
            ? this.i18n.t('myAttempts.pendingScore')
            : this.regionalFormat.number(detail.effectiveScore, '1.0-2'),
        originalScore:
          !confirmed || detail.score === null
            ? this.i18n.t('myAttempts.pendingScore')
            : this.regionalFormat.number(detail.score, '1.0-2'),
        late: detail.late,
        actionUrl: action?.url ?? null,
        actionChallengeId: action?.queryParams?.['challengeId'] ?? null,
        actionCourseId: action?.queryParams?.['courseId'] ?? null,
        action: action ? this.i18n.t(action.key) : null,
        actionLabel: action
          ? this.i18n.t('myAttempts.actionNamed', {
              action: this.i18n.t(action.key),
              title: attempt.title ?? this.i18n.t('myAttempts.unknownTitle'),
              number: detail.attemptNumber ?? this.i18n.t('myAttempts.notAvailable'),
            })
          : null,
      };
    });
  });

  constructor() {
    this.breadcrumbs.bindParentCrumb(() => this.roadmapReturn.parents());
    this.destroyRef.onDestroy(() => clearTimeout(this.searchTimer));
  }

  onSearchChange(value: string): void {
    this.searchQuery.set(value);
    clearTimeout(this.searchTimer);
    if (!value.trim()) {
      this.applySearch();
      return;
    }
    this.searchTimer = setTimeout(() => this.applySearch(), 300);
  }

  applySearch(): void {
    clearTimeout(this.searchTimer);
    const trimmed = this.searchQuery().trim();
    if (trimmed === this.appliedSearchQuery()) {
      return;
    }
    this.appliedSearchQuery.set(trimmed);
    if (this.params().get('page')) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParamsHandling: 'merge',
        queryParams: { page: null },
        replaceUrl: true,
      });
    }
  }

  setFilter(key: 'search' | 'status' | 'type', value: string): void {
    if (key === 'search') {
      this.onSearchChange(value);
      return;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParamsHandling: 'merge',
      queryParams: { [key]: value || null, page: null },
      replaceUrl: true,
    });
  }

  clearFilters(): void {
    clearTimeout(this.searchTimer);
    this.searchQuery.set('');
    this.appliedSearchQuery.set('');
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParamsHandling: 'merge',
      queryParams: { search: null, status: null, type: null, page: null },
      replaceUrl: true,
    });
  }

  setPage(page: number): void {
    void this.router
      .navigate([], {
        relativeTo: this.route,
        queryParamsHandling: 'merge',
        queryParams: { page: page || null },
      })
      .then(() =>
        this.host.nativeElement.querySelector<HTMLElement>('app-page generic-title')?.focus(),
      );
  }

  setPageSize(size: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParamsHandling: 'merge',
      queryParams: { size, page: null },
      replaceUrl: true,
    });
  }

  setMode(mode: ViewMode): void {
    this.mode.set(mode);
    persistViewMode(VIEW_KEY, mode);
  }
}
