import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericCallout,
  GenericCellName,
  GenericEmptyState,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { valueOr } from '../../../../core/http/safe-resource';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { PAGE_SIZE, PAGE_SIZE_OPTIONS, persistedPageSize } from '../../../../core/pagination';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import {
  BreadcrumbService,
  PageCrumb,
  ParentCrumb,
} from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { challengeErrorStatus, inlineErrors } from '../../data-access/challenge-error-message';
import { ChallengesService } from '../../data-access/challenges.service';
import { CHALLENGES_HELP_TOPICS } from '../../help-topics';
import {
  ChallengeCourseAssignment,
  CourseAttempt,
  EnrichedCourseAttempt,
  StudentInfo,
} from '../../data-access/student-attempts.models';
import { StudentAttemptsService } from '../../data-access/student-attempts.service';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

export type AttemptFilterOption =
  'ALL' | 'PASSED' | 'NOT_PASSED' | 'AWAITING_CORRECTION' | 'STARTED' | 'CLOSED';

/** Attempts per page, the same as the challenge catalog table. */
export const ATTEMPTS_PAGE_SIZE = PAGE_SIZE.list;

@Component({
  selector: 'app-challenge-student-attempts-page',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    ErrorStateComponent,
    GenericTitle,
    GenericBadge,
    GenericButtonStyle,
    GenericCallout,
    GenericCellName,
    GenericEmptyState,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    HelpHintComponent,
    RouterLink,
    TPipe,
  ],
  templateUrl: './challenge-student-attempts-page.component.html',
  styleUrl: './challenge-student-attempts-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeStudentAttemptsPageComponent {
  protected readonly help = CHALLENGES_HELP_TOPICS;

  private readonly permissions = inject(PermissionsService);
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly attemptsService = inject(StudentAttemptsService);
  private readonly challengesService = inject(ChallengesService);
  private readonly coursesService = inject(CoursesService);
  readonly i18n = inject(I18nPort);
  private readonly breadcrumbs = inject(BreadcrumbService);

  readonly parentCrumb = computed<ParentCrumb>(() => {
    const courseId = this.courseId();
    if (courseId) {
      const courseLabel = this.courseName() || null;
      const crumbs: PageCrumb[] = [
        { label: this.i18n.t('navbar.items.courses'), path: '/courses' },
      ];
      if (courseLabel) {
        crumbs.push({
          label: courseLabel,
          path: `/courses/${encodeURIComponent(courseId)}/general`,
        });
      }
      return crumbs;
    }
    return null;
  });

  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  readonly challengeId = computed(() => this.params().get('challengeId')?.trim() ?? '');
  readonly assignedCourses = signal<ChallengeCourseAssignment[]>([]);
  readonly isLoadingAssignedCourses = signal(true);
  readonly selectedCourseId = signal<string>('');

  readonly courseId = computed(() => this.selectedCourseId());

  readonly statusFilter = signal<AttemptFilterOption>('ALL');
  readonly searchQuery = signal<string>('');

  readonly studentsMap = signal<Map<string, StudentInfo>>(new Map());
  readonly isLoadingStudents = signal(true);
  readonly isLoadingCourse = signal(true);
  readonly namesUnavailable = signal(false);
  readonly enrollmentsFailed = signal(false);
  readonly rosterFailed = signal(false);
  readonly courseName = signal<string>('');

  private readonly retryAssignments = signal(0);
  private readonly retryCourse = signal(0);

  readonly courseError = signal<unknown>(null);
  readonly assignmentError = signal<unknown>(null);

  readonly page = signal(0);
  readonly pageSize = persistedPageSize(ATTEMPTS_PAGE_SIZE);
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS.list;

  readonly attemptsResource = this.attemptsService.getAttemptsResource(
    this.courseId,
    this.challengeId,
    {
      page: this.page,
      size: this.pageSize,
      filter: this.statusFilter,
      search: this.searchQuery,
    },
    inlineErrors(),
  );

  /**
   * True when the backend answered with a page, an empty one (`totalElements: 0`) included. A
   * backend that still returns the whole list keeps the in-memory filter and slice as a fallback.
   */
  readonly isServerPaged = computed(
    () => valueOr(this.attemptsResource, undefined)?.totalElements != null,
  );

  readonly isLoadingTable = computed(
    () =>
      Boolean(this.selectedCourseId()) &&
      (this.attemptsResource.isLoading() || this.isLoadingStudents()),
  );

  readonly versionsResource = this.challengesService.getChallengeVersionsResource(
    this.challengeId,
    inlineErrors(),
  );

  readonly errorMessage = computed<string | null>(() => {
    const err =
      this.attemptsResource.error() ??
      this.versionsResource.error() ??
      this.assignmentError() ??
      this.courseError();
    if (!err) return null;

    const status = challengeErrorStatus(err);
    if (status === 401) return this.i18n.t('studentAttempts.errors.sessionExpired');
    if (status === 403) return this.i18n.t('studentAttempts.errors.forbidden');
    if (status === 404) return this.i18n.t('studentAttempts.errors.notFound');
    if (status >= 500) return this.i18n.t('studentAttempts.errors.serviceUnavailable');
    if (err instanceof HttpErrorResponse && status === 0)
      return this.i18n.t('studentAttempts.errors.network');
    return this.i18n.t('studentAttempts.errors.generic');
  });

  readonly isInitialLoading = computed(() => {
    if (this.errorMessage() != null) {
      return false;
    }
    // Unified initial loading only applies when exactly one course is available
    if (this.assignedCourses().length !== 1 || !this.selectedCourseId()) {
      return false;
    }
    const versionsLoading = this.versionsResource.isLoading() && !this.versionsResource.hasValue();
    const courseLoading = this.isLoadingCourse();
    const attemptsLoading = this.attemptsResource.isLoading() && !this.attemptsResource.hasValue();
    const studentsLoading = this.isLoadingStudents();

    return versionsLoading || courseLoading || attemptsLoading || studentsLoading;
  });

  readonly isLoadingCourseMeta = computed(() => {
    if (this.errorMessage() != null) {
      return false;
    }
    if (this.isLoadingAssignedCourses()) {
      return true;
    }
    if (this.assignedCourses().length === 1 && this.selectedCourseId()) {
      return this.isLoadingCourse() || this.isInitialLoading();
    }
    return false;
  });

  readonly isLoadingTitle = computed(() => {
    if (this.errorMessage() != null) {
      return false;
    }
    const versionsLoading = this.versionsResource.isLoading() && !this.versionsResource.hasValue();
    if (versionsLoading) {
      return true;
    }
    if (this.isLoadingAssignedCourses()) {
      return true;
    }
    if (this.assignedCourses().length === 1 && this.selectedCourseId()) {
      return this.isInitialLoading();
    }
    return false;
  });

  readonly challengeTitle = computed(() => {
    this.i18n.lang();
    const versions = valueOr(this.versionsResource, undefined);
    // A blank title falls back too, so the heading never comes out empty. Written as an
    // `if` because `??` only catches null/undefined and `||` is not allowed here.
    const title = versions?.[0]?.title?.trim();
    if (title) return title;
    return this.i18n.t('studentAttempts.title');
  });

  readonly challengeVersion = computed<number | null>(() => {
    const versions = valueOr(this.versionsResource, undefined);
    return versions?.[0]?.versionNumber ?? null;
  });

  /**
   * The tracking link opens the author-only submissions tracking (route `authorChallenges`, scoped
   * to the caller's own cohorts), while this page also admits ADMIN. Same rule as the catalog.
   */
  readonly canViewTracking = computed(
    () => this.permissions.can('authorChallenges') && this.permissions.can('listOwnCohorts'),
  );

  readonly courseOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const unnamed = this.i18n.t('studentAttempts.unnamedCourse');
    return this.assignedCourses().map(c => {
      // A blank name falls back too, so the option is never empty. `??` only catches
      // null/undefined, and `||`/ternaries are rejected here, so the blank case is
      // decided with an explicit `if`.
      const name = c.courseName?.trim();
      if (!name) return { value: c.courseId, label: unnamed };
      return { value: c.courseId, label: name };
    });
  });

  readonly statusOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'ALL', label: this.i18n.t('studentAttempts.filterStatuses.ALL') },
      { value: 'PASSED', label: this.i18n.t('studentAttempts.filterStatuses.PASSED') },
      { value: 'NOT_PASSED', label: this.i18n.t('studentAttempts.filterStatuses.NOT_PASSED') },
      {
        value: 'AWAITING_CORRECTION',
        label: this.i18n.t('studentAttempts.filterStatuses.AWAITING_CORRECTION'),
      },
      { value: 'STARTED', label: this.i18n.t('studentAttempts.filterStatuses.STARTED') },
      { value: 'CLOSED', label: this.i18n.t('studentAttempts.filterStatuses.CLOSED') },
    ];
  });

  resolveAttemptFilterCategory(attempt: CourseAttempt): AttemptFilterOption {
    if (attempt.closureReason != null || attempt.status === 'FAILED') {
      return 'CLOSED';
    }
    if (attempt.status === 'COMPLETED') {
      if (attempt.verdict === 'PASSED') return 'PASSED';
      if (attempt.verdict === 'FAILED') return 'NOT_PASSED';
      return 'PASSED';
    }
    if (
      attempt.status === 'SUBMITTED' ||
      attempt.status === 'EVALUATING' ||
      attempt.status === 'PENDING_MANUAL'
    ) {
      return 'AWAITING_CORRECTION';
    }
    if (attempt.status === 'STARTED' || attempt.status === 'PROVISIONING') {
      return 'STARTED';
    }
    return 'ALL';
  }

  readonly enrichedAttempts = computed<EnrichedCourseAttempt[]>(() => {
    this.i18n.lang();
    const attempts = valueOr(this.attemptsResource, undefined)?.items ?? [];
    const map = this.studentsMap();
    const serverPaged = this.isServerPaged();
    const query = serverPaged ? '' : this.searchQuery().trim().toLowerCase();
    const filter = serverPaged ? 'ALL' : this.statusFilter();

    return attempts
      .map(attempt => {
        const student = map.get(attempt.studentId);
        const fullName = student?.fullName?.trim() ?? '';
        const studentNumber = student?.studentNumber ?? null;
        const studentEmail = student?.email ?? null;
        const studentName =
          fullName !== ''
            ? fullName
            : (studentEmail ?? studentNumber ?? this.formatUnknownStudent());

        return {
          ...attempt,
          studentName,
          studentNumber,
          studentEmail,
        };
      })
      .filter(item => {
        if (filter && filter !== 'ALL' && this.resolveAttemptFilterCategory(item) !== filter) {
          return false;
        }
        if (!query) return true;
        return (
          item.studentName.toLowerCase().includes(query) ||
          (item.studentNumber?.toLowerCase().includes(query) ?? false)
        );
      });
  });

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'student', header: this.i18n.t('studentAttempts.columns.student') },
      {
        key: 'attemptNumber',
        header: this.i18n.t('studentAttempts.columns.attemptNumber'),
        align: 'center',
      },
      { key: 'status', header: this.i18n.t('studentAttempts.columns.status') },
      { key: 'score', header: this.i18n.t('studentAttempts.columns.score'), align: 'center' },
      { key: 'duration', header: this.i18n.t('studentAttempts.columns.duration'), align: 'center' },
      { key: 'dates', header: this.i18n.t('studentAttempts.columns.dates') },
    ];
  });

  readonly totalAttempts = computed(
    () =>
      valueOr(this.attemptsResource, undefined)?.totalElements ?? this.enrichedAttempts().length,
  );
  readonly filterResultAnnouncement = computed(() => {
    this.i18n.lang();
    const isFiltered = this.searchQuery().trim() !== '' || this.statusFilter() !== 'ALL';
    if (!isFiltered) {
      return '';
    }
    return this.i18n.t('studentAttempts.filterResultsAnnouncement', {
      count: this.totalAttempts(),
    });
  });

  readonly paginatedAttempts = computed<EnrichedCourseAttempt[]>(() => {
    const all = this.enrichedAttempts();
    if (this.isServerPaged()) {
      return all;
    }
    const size = this.pageSize();
    let currentPage = this.page();
    if (currentPage * size >= all.length && all.length > 0) {
      currentPage = 0;
    }
    const start = currentPage * size;
    return all.slice(start, start + size);
  });

  readonly tableRows = computed<GenericTableRow[]>(() =>
    this.paginatedAttempts().map(item => ({ id: item.attemptId })),
  );

  readonly tableRegion = viewChild<ElementRef<HTMLElement>>('tableRegion');

  private readonly rowMap = computed(
    () => new Map(this.enrichedAttempts().map(item => [item.attemptId, item])),
  );

  /** Course explicitly requested by the URL (path param first, then `?courseId=`). */
  private requestedCourseId(): string {
    const paramCourse = this.params().get('courseId');
    const queryCourse = this.queryParams().get('courseId');
    return (paramCourse ?? queryCourse ?? '').trim();
  }

  constructor() {
    this.breadcrumbs.bindParentCrumb(() => this.parentCrumb());
    effect(onCleanup => {
      this.retryAssignments();
      const chId = this.challengeId();
      if (!chId) {
        this.assignedCourses.set([]);
        this.isLoadingAssignedCourses.set(false);
        this.selectedCourseId.set('');
        return;
      }

      this.isLoadingAssignedCourses.set(true);
      this.assignmentError.set(null);
      const subscription = this.attemptsService.getChallengeAssignedCourses(chId).subscribe({
        next: assigned => {
          const requested = this.requestedCourseId();

          // The assignment list only holds the courses the caller owns, so a teacher who reaches
          // the page from a course tab (explicit course in the URL) would see "no courses". The
          // attempts endpoint authorizes the course itself, so the requested one is always kept.
          const courses =
            requested && !assigned.some(c => c.courseId === requested)
              ? [...assigned, { courseId: requested, courseName: requested.slice(0, 8) }]
              : assigned;
          this.assignedCourses.set(courses);
          this.isLoadingAssignedCourses.set(false);

          if (requested) {
            this.selectedCourseId.set(requested);
          } else if (courses.length === 1) {
            this.selectedCourseId.set(courses[0].courseId);
          } else {
            this.selectedCourseId.set('');
          }
        },
        error: (error: unknown) => {
          // The course in the URL stays selected even when the assignment lookup fails.
          const requested = this.requestedCourseId();
          this.assignedCourses.set(
            requested ? [{ courseId: requested, courseName: requested.slice(0, 8) }] : [],
          );
          this.isLoadingAssignedCourses.set(false);
          this.selectedCourseId.set(requested);
          this.assignmentError.set(error);
        },
      });
      onCleanup(() => subscription.unsubscribe());
    });

    effect(onCleanup => {
      this.retryCourse();
      const cId = this.courseId();
      if (!cId) {
        this.courseName.set('');
        this.courseError.set(null);
        this.isLoadingCourse.set(false);
        return;
      }

      this.isLoadingCourse.set(true);
      this.courseError.set(null);
      const assigned = this.assignedCourses().find(c => c.courseId === cId);
      const fallbackCourseName =
        assigned?.courseName?.trim() ??
        untracked(() => this.i18n.t('studentAttempts.unnamedCourse'));

      if (assigned?.courseName?.trim()) {
        this.courseName.set(assigned.courseName.trim());
      }
      const subscription = this.coursesService.getCohortById(cId).subscribe({
        next: detail => {
          // The base name can be null while settings carry the display name.
          this.courseName.set(cohortDisplayName(detail).trim() || fallbackCourseName);
          this.courseError.set(null);
          this.isLoadingCourse.set(false);
        },
        error: (err: unknown) => {
          if ([401, 403, 404].includes(challengeErrorStatus(err))) {
            this.courseError.set(err);
          } else if (!this.courseName()) {
            this.courseName.set(fallbackCourseName);
          }
          this.isLoadingCourse.set(false);
        },
      });
      onCleanup(() => subscription.unsubscribe());
    });

    effect(onCleanup => {
      const cId = this.courseId();
      if (!cId) {
        this.studentsMap.set(new Map());
        this.namesUnavailable.set(false);
        this.enrollmentsFailed.set(false);
        this.rosterFailed.set(false);
        this.isLoadingStudents.set(false);
        return;
      }

      this.isLoadingStudents.set(true);
      this.namesUnavailable.set(false);
      this.enrollmentsFailed.set(false);
      this.rosterFailed.set(false);
      const subscription = this.attemptsService.getCourseStudents(cId).subscribe({
        next: ({ directory, enrollmentsFailed, rosterFailed }) => {
          this.studentsMap.set(directory);
          this.enrollmentsFailed.set(enrollmentsFailed);
          this.rosterFailed.set(rosterFailed);
          // A failed source gets its own warning; an empty directory without a
          // failure means the course has no students yet. Either way the
          // attempts stay visible and the fallback identifiers apply.
          this.namesUnavailable.set(directory.size === 0 && !enrollmentsFailed && !rosterFailed);
          this.isLoadingStudents.set(false);
        },
        error: () => {
          this.studentsMap.set(new Map());
          this.namesUnavailable.set(false);
          this.enrollmentsFailed.set(true);
          this.rosterFailed.set(true);
          this.isLoadingStudents.set(false);
        },
      });
      onCleanup(() => subscription.unsubscribe());
    });
  }

  /** Retries the failed source while preserving the current search and status filters. */
  retryLoad(): void {
    if (this.attemptsResource.error()) this.attemptsResource.reload();
    if (this.versionsResource.error()) this.versionsResource.reload();
    if (this.assignmentError()) this.retryAssignments.update(value => value + 1);
    if (this.courseError()) this.retryCourse.update(value => value + 1);
  }

  rowFor(row: GenericTableRow): EnrichedCourseAttempt {
    return this.rowMap().get(String(row['id']))!;
  }

  /** Secondary line of the student cell: the student number and the email, when known. */
  studentSub(item: EnrichedCourseAttempt): string {
    const parts: string[] = [];
    if (item.studentNumber) {
      parts.push(`${this.i18n.t('studentAttempts.legajo')}: ${item.studentNumber}`);
    }
    if (item.studentEmail) parts.push(item.studentEmail);
    return parts.join(' · ');
  }

  onCourseChange(courseId: string): void {
    this.selectedCourseId.set(courseId);
    this.page.set(0);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { courseId: courseId || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  onStatusChange(status: string): void {
    this.statusFilter.set((status || 'ALL') as AttemptFilterOption);
    this.page.set(0);
  }

  onSearchChange(query: string): void {
    this.searchQuery.set(query);
    this.page.set(0);
  }

  onPageChange(newPage: number): void {
    this.page.set(newPage);
    this.tableRegion()?.nativeElement.focus();
  }

  /** A new page size always restarts from the first page. */
  onPageSizeChange(size: number): void {
    this.pageSize.set(size);
    this.page.set(0);
  }

  formatUnknownStudent(): string {
    return this.i18n.t('studentAttempts.unknownStudent');
  }

  isExtraordinaryClosure(attempt: CourseAttempt): boolean {
    return attempt.closureReason != null;
  }

  isInProgress(attempt: CourseAttempt): boolean {
    return ['STARTED', 'SUBMITTED', 'EVALUATING', 'PROVISIONING', 'PENDING_MANUAL'].includes(
      attempt.status,
    );
  }

  displayScore(attempt: CourseAttempt): string {
    if (this.isExtraordinaryClosure(attempt) || this.isInProgress(attempt)) {
      return '—';
    }

    if (attempt.effectiveScore != null) {
      const eff = this.formatScore(attempt.effectiveScore);
      if (attempt.score != null && attempt.score !== attempt.effectiveScore) {
        return `${eff} (${this.i18n.t('studentAttempts.baseScoreAbbr', { score: this.formatScore(attempt.score) })})`;
      }
      return eff;
    }

    if (attempt.score != null) {
      return this.formatScore(attempt.score);
    }

    return '—';
  }

  private formatScore(score: number): string {
    return this.regionalFormat.number(score);
  }

  statusTone(
    attempt: CourseAttempt,
  ): 'primary' | 'secondary' | 'success' | 'danger' | 'gold' | 'neutral' {
    const category = this.resolveAttemptFilterCategory(attempt);
    switch (category) {
      case 'PASSED':
        return 'success';
      case 'NOT_PASSED':
        return 'danger';
      case 'AWAITING_CORRECTION':
        return 'gold';
      case 'STARTED':
        return attempt.status === 'PROVISIONING' ? 'secondary' : 'primary';
      case 'CLOSED':
      default:
        return 'neutral';
    }
  }

  statusAppearance(attempt: CourseAttempt): 'soft' | 'outline' {
    return this.resolveAttemptFilterCategory(attempt) === 'CLOSED' ? 'outline' : 'soft';
  }

  statusLabel(attempt: CourseAttempt): string {
    const category = this.resolveAttemptFilterCategory(attempt);
    switch (category) {
      case 'PASSED':
        return this.i18n.t('studentAttempts.filterStatuses.PASSED');
      case 'NOT_PASSED':
        return this.i18n.t('studentAttempts.filterStatuses.NOT_PASSED');
      case 'AWAITING_CORRECTION':
        return this.i18n.t('studentAttempts.filterStatuses.AWAITING_CORRECTION');
      case 'STARTED':
        return this.i18n.t('studentAttempts.filterStatuses.STARTED');
      case 'CLOSED':
      default:
        return this.i18n.t('studentAttempts.filterStatuses.CLOSED');
    }
  }

  closureReasonTooltip(attempt: CourseAttempt): string | null {
    if (!attempt.closureReason) return null;
    const reasonKey = `studentAttempts.closureReasons.${attempt.closureReason}`;
    return this.i18n.has(reasonKey) ? this.i18n.t(reasonKey) : attempt.closureReason;
  }

  formatDuration(durationMinutes: number | null): string {
    if (durationMinutes == null) return '—';
    return this.i18n.t('studentAttempts.durationMinutes', { count: durationMinutes });
  }

  dateTimeLabel(isoDate: string | null): string {
    if (!isoDate) return '—';
    const parsed = new Date(isoDate);
    if (Number.isNaN(parsed.getTime())) return '—';

    return this.regionalFormat.dateTime(isoDate);
  }
}
