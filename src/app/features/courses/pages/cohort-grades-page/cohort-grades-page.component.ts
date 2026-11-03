import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericDrawer,
  GenericEmptyState,
  GenericIcon,
  GenericMenuItem,
  GenericPagination,
  GenericSelectOption,
  GenericSkeleton,
  GenericStatusIcon,
  GenericTooltip,
  ViewMode,
} from '@2026-p4-fe/ui';

import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { userErrorMessage } from '../../../../core/http';
import { httpStatusOf } from '../../../../core/models/problem-details.model';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { ExportService } from '../../../../core/services/export.service';
import { SubmissionTrackingService } from '../../../challenges/data-access/submission-tracking.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
import {
  CourseGradeBreakdown,
  CourseGradeStatus,
  GradeCellState,
  GradebookFilters,
  GradebookRow,
  GradebookSnapshot,
  NO_GRADEBOOK_FILTERS,
} from '../../data-access/cohort-grades.models';
import { CohortGradesService } from '../../data-access/cohort-grades.service';
import {
  filterGradebookRows,
  gradebookCsv,
  gradebookRows,
} from '../../data-access/cohort-grades.view';
import { readGradesView, storeGradesView } from '../../data-access/grades-view-preference';
import {
  AttemptAnnulmentModalComponent,
  type AttemptAnnulmentTarget,
} from '../../ui/attempt-annulment-modal/attempt-annulment-modal.component';
import {
  BreakdownLoadState,
  CohortGradeBreakdownComponent,
} from '../../ui/cohort-grade-breakdown/cohort-grade-breakdown.component';
import { CohortGradesCardsComponent } from '../../ui/cohort-grades-cards/cohort-grades-cards.component';
import { CohortGradesTableComponent } from '../../ui/cohort-grades-table/cohort-grades-table.component';
import { CohortGradesToolbarComponent } from '../../ui/cohort-grades-toolbar/cohort-grades-toolbar.component';

const PAGE_SIZE = 10;

const COURSE_STATUSES: CourseGradeStatus[] = ['APPROVED', 'FAILED', 'IN_PROGRESS', 'NOT_STARTED'];
const CELL_STATES: GradeCellState[] = [
  'notStarted',
  'inProgress',
  'pendingCorrection',
  'passed',
  'failed',
];

/** What the page shows instead of (or as) the gradebook. */
type GradebookView = 'loading' | 'error' | 'noChallenges' | 'noStudents' | 'filtered' | 'ready';

/** Fields and pickers own the arrow keys, so the drawer shortcut never steals them mid-edit. */
function isArrowKeyField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/**
 * "Calificaciones" tab of a cohort: the read-only gradebook Motor computes for each student.
 * Defaults to the list view, since it is dense tabular data; the layout choice is remembered.
 * The whole cohort is loaded once and every filter, and the pagination, runs locally.
 * A student's breakdown opens in a drawer, so the grid, its scroll position and the pager stay put;
 * the footer of that drawer walks the filtered roster with two buttons and the arrow keys.
 */
// ui-review: the cards/list GenericViewToggle lives in CohortGradesToolbarComponent.
@Component({
  selector: 'app-cohort-grades-page',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    ErrorStateComponent,
    AttemptAnnulmentModalComponent,
    CohortGradeBreakdownComponent,
    GenericButton,
    GenericButtonStyle,
    GenericDrawer,
    GenericEmptyState,
    GenericIcon,
    GenericPagination,
    GenericSkeleton,
    GenericStatusIcon,
    GenericTooltip,
    OverlayFocusDirective,
    CohortGradesCardsComponent,
    CohortGradesTableComponent,
    CohortGradesToolbarComponent,
    TPipe,
  ],
  templateUrl: './cohort-grades-page.component.html',
  styleUrl: './cohort-grades-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    // The drawer owns the arrow keys only while it is open; `onDrawerKeydown` decides.
    '(document:keydown)': 'onDrawerKeydown($event)',
  },
})
export class CohortGradesPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly gradesService = inject(CohortGradesService);
  private readonly attempts = inject(SubmissionTrackingService);
  private readonly groupsService = inject(CohortGroupsService);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  /** Saves the generated files: the shared download of core (audit #1314, B-02). */
  private readonly exportService = inject(ExportService);
  private readonly permissions = inject(PermissionsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  private readonly results = viewChild<ElementRef<HTMLElement>>('results');

  readonly cohortId = computed<string | undefined>(() => {
    const id = this.facade.cohort()?.id?.trim();
    return id?.length ? id : undefined;
  });
  readonly studentId = input<string>();

  /** A direct return from telemetry restores the student even on a later roster page. */
  private readonly restoreSelection = effect(() => {
    const id = this.studentId();
    const rows = this.visibleRows();
    const index = rows.findIndex(row => row.student.userId === id);
    if (id && index >= 0) {
      untracked(() => {
        this.page.set(Math.floor(index / this.pageSize));
        this.selectedStudentId.set(id);
      });
    }
  });

  readonly gradebook = this.gradesService.gradebook(() => {
    const cohortId = this.cohortId();
    return cohortId ? { cohortId } : undefined;
  });
  /** Only feeds the group filter, which stays empty when the load fails: no global toast. */
  private readonly groups = this.groupsService.listGroups(() => this.cohortId(), { quiet: true });

  readonly search = signal('');
  readonly groupId = signal('');
  /** `challengeId` query param: the telemetry back link sets it and the toolbar filter keeps it. */
  readonly challengeId = input<string>();
  /**
   * Challenge filter of the toolbar and of the student drawer, which expands that challenge. It
   * follows the query param, and `setChallengeFilter` writes it back so both stay in step.
   */
  readonly challengeFilter = linkedSignal(() => this.challengeId() ?? '');
  readonly viewMode = signal<ViewMode>(readGradesView());
  /** Fixed by the screen: the kit's pager no longer offers a page size select. */
  readonly pageSize = PAGE_SIZE;

  /** Remembers the layout as a UI preference (never a token, so storage is allowed). */
  private readonly rememberView = effect(() => storeGradesView(this.viewMode()));

  private readonly filters = computed<GradebookFilters>(() => ({
    search: this.search(),
    groupId: this.groupId() ?? null,
    challengeId: this.challengeFilter(),
  }));

  /** Changing a filter goes back to the first page; toggling the view does not. */
  readonly page = linkedSignal<GradebookFilters, number>({
    source: this.filters,
    computation: () => 0,
  });

  /** A failed load must not throw from `value()`; the error has its own state. */
  private readonly snapshot = computed<GradebookSnapshot | undefined>(() =>
    this.gradebook.hasValue() ? this.gradebook.value() : undefined,
  );

  readonly columns = computed(() => this.snapshot()?.columns ?? []);

  private readonly rows = computed<GradebookRow[]>(() => {
    const snapshot = this.snapshot();
    return snapshot ? gradebookRows(snapshot.students, snapshot.columns, snapshot.matrix) : [];
  });

  readonly visibleRows = computed(() => filterGradebookRows(this.rows(), this.filters()));

  readonly pageRows = computed(() => {
    const start = this.page() * this.pageSize;
    return this.visibleRows().slice(start, start + this.pageSize);
  });

  /** A chosen challenge narrows the grade detail while student/group filters narrow the roster. */
  readonly isChallengeFiltered = computed(() => Boolean(this.challengeFilter()));

  readonly shownColumns = computed(() => {
    const challengeId = this.challengeFilter();
    return challengeId
      ? this.columns().filter(column => column.challengeId === challengeId)
      : this.columns();
  });

  readonly shownRows = computed<GradebookRow[]>(() => {
    const challengeId = this.challengeFilter();
    if (!challengeId) return this.visibleRows();
    return this.visibleRows().map(row => {
      const cells = row.cells.filter(cell => cell.challengeId === challengeId);
      return {
        ...row,
        cells,
        passedChallenges: cells.filter(cell => cell.state === 'passed').length,
        pendingCorrections: cells.filter(cell => cell.state === 'pendingCorrection').length,
      };
    });
  });

  readonly shownPageRows = computed<GradebookRow[]>(() => {
    const start = this.page() * this.pageSize;
    return this.shownRows().slice(start, start + this.pageSize);
  });

  readonly view = computed<GradebookView>(() => {
    const snapshot = this.snapshot();
    if (!snapshot) {
      return this.gradebook.status() === 'error' ? 'error' : 'loading';
    }
    if (!snapshot.columns.length) {
      return 'noChallenges';
    }
    if (!snapshot.students.length) {
      return 'noStudents';
    }
    return this.visibleRows().length ? 'ready' : 'filtered';
  });

  readonly groupOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const groups = this.groups.hasValue() ? (this.groups.value() ?? []) : [];
    return [
      { value: '', label: this.i18n.t('courses.grades.toolbar.allGroups') },
      ...groups.map(group => ({ value: group.id, label: group.name })),
    ];
  });

  readonly challengeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const cols = this.columns();
    if (!cols.length) return [];
    return [
      { value: '', label: this.i18n.t('courses.grades.toolbar.allChallenges') },
      ...cols.map(column => ({ value: column.challengeId, label: column.title })),
    ];
  });

  /**
   * TEMPORARY, while the challenges screen is retired: correcting stays reachable from here.
   * The submissions of each challenge follow the authoring capability; the queue, the one its route asks for.
   */
  private readonly canCorrect = computed(() => this.permissions.can('authorChallenges'));

  readonly canCorrectTheory = computed(() => this.permissions.can('correctTheoreticalAnswers'));

  /** Cancelling an open attempt: the Motor checks the reason and the staff role on its side. */
  readonly canAnnulAttempts = computed(() => this.permissions.can('annulAttempts'));

  readonly submissionItems = computed<GenericMenuItem[]>(() =>
    this.canCorrect()
      ? this.columns().map(column => ({ id: column.challengeId, label: column.title }))
      : [],
  );

  /** The submissions to review of the course, for who may read the evidence of the attempts. */
  readonly reviewQueueLink = computed(() => {
    const cohortId = this.cohortId();
    return cohortId && this.permissions.can('viewAttemptEvidence')
      ? '/courses/' + encodeURIComponent(cohortId) + '/review-queue'
      : null;
  });

  /**
   * Recalculating grades is offered for one practical challenge at a time, the one the toolbar filters: it is
   * the way into the recalculation page that does not depend on having just edited the challenge.
   */
  readonly recalculationLink = computed(() => {
    const challengeId = this.challengeFilter();
    const column = this.columns().find(candidate => candidate.challengeId === challengeId);
    return challengeId &&
      column &&
      column.contentType !== 'THEORETICAL' &&
      this.permissions.can('recalculateGrades')
      ? '/challenges/practical/recalculation/' + encodeURIComponent(challengeId)
      : null;
  });

  /** How Motor computed the final grade, so the number can be read without guessing. */
  readonly policy = computed<string | null>(() => {
    this.i18n.lang();
    const matrix = this.snapshot()?.matrix;
    if (!matrix) {
      return null;
    }
    return this.i18n.t('courses.grades.policy', {
      rule: this.i18n.t('courses.grades.rule.' + matrix.rule),
      threshold: matrix.approvalThreshold,
    });
  });

  readonly approvalThreshold = computed<number>(
    () => this.snapshot()?.matrix?.approvalThreshold ?? 60,
  );

  readonly helpText = computed<string>(() => {
    this.i18n.lang();
    const intro = this.i18n.t('courses.grades.intro');
    const policy = this.policy();
    return policy ? `${intro} ${policy}` : intro;
  });

  /** Spoken status of the list: loading, then how many students the filters leave. */
  readonly liveStatus = computed<string>(() => {
    this.i18n.lang();
    switch (this.view()) {
      case 'loading':
        return this.i18n.t('courses.grades.states.loading');
      case 'ready':
      case 'filtered':
        return this.i18n.t('courses.grades.states.loaded', { count: this.visibleRows().length });
      default:
        return '';
    }
  });

  /** Student whose breakdown is open in the drawer, or null; a new filter or page closes it. */
  readonly selectedStudentId = linkedSignal<unknown, string | null>({
    source: () => [this.filters(), this.page()],
    computation: () => null,
  });

  /** The row behind the drawer: its name is the drawer heading, so it is read from the grid. */
  readonly selectedStudent = computed<GradebookRow | null>(
    () => this.visibleRows().find(row => row.student.userId === this.selectedStudentId()) ?? null,
  );

  /** Position of the open student in the filtered roster; -1 while the drawer is closed. */
  readonly selectedStudentIndex = computed<number>(() =>
    this.visibleRows().findIndex(row => row.student.userId === this.selectedStudentId()),
  );

  readonly hasPreviousStudent = computed<boolean>(() => this.selectedStudentIndex() > 0);

  readonly hasNextStudent = computed<boolean>(() => {
    const index = this.selectedStudentIndex();
    return index >= 0 && index < this.visibleRows().length - 1;
  });

  /** What the drawer footer says while walking the roster: `Estudiante X de Y`. */
  readonly selectedStudentPosition = computed<string>(() => {
    this.i18n.lang();
    const index = this.selectedStudentIndex();
    return index < 0
      ? ''
      : this.i18n.t('courses.grades.drawer.counter', {
          index: index + 1,
          total: this.visibleRows().length,
        });
  });

  /** Second line of the drawer: the student's file number, when the roster has one. */
  readonly selectedStudentSubtitle = computed<string>(() => {
    this.i18n.lang();
    const number = this.selectedStudent()?.student.studentNumber;
    return number ? this.i18n.t('courses.grades.table.studentNumber', { number }) : '';
  });

  readonly breakdown = this.gradesService.breakdown(() => {
    const cohortId = this.cohortId();
    const studentId = this.selectedStudentId();
    return cohortId && studentId ? { cohortId, studentId, columns: this.columns() } : undefined;
  });

  readonly breakdownState = computed<BreakdownLoadState>(() => {
    if (this.breakdown.hasValue()) {
      return 'ready';
    }
    return this.breakdown.status() === 'error' ? 'error' : 'loading';
  });

  readonly breakdownData = computed<CourseGradeBreakdown | null>(() =>
    this.breakdown.hasValue() ? (this.breakdown.value() ?? null) : null,
  );

  selectStudent(studentId: string | null): void {
    this.selectedStudentId.set(studentId);
  }

  /** Drawer footer: walks back one student of the filtered roster, page included. */
  selectPreviousStudent(): void {
    if (this.hasPreviousStudent()) {
      this.selectStudentAt(this.selectedStudentIndex() - 1);
    }
  }

  /** Drawer footer: walks forward one student of the filtered roster, page included. */
  selectNextStudent(): void {
    if (this.hasNextStudent()) {
      this.selectStudentAt(this.selectedStudentIndex() + 1);
    }
  }

  /**
   * Left and right arrows move through the roster while the breakdown is open, the way a professor
   * reads a class list. Fields keep their own arrow-key behaviour, and with the drawer closed the
   * keys mean nothing here.
   */
  onDrawerKeydown(event: KeyboardEvent): void {
    if (
      this.annulTarget() !== null ||
      this.selectedStudentId() === null ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    ) {
      return;
    }
    if (isArrowKeyField(event.target)) {
      return;
    }
    if (event.key === 'ArrowRight' && this.hasNextStudent()) {
      event.preventDefault();
      this.selectNextStudent();
    } else if (event.key === 'ArrowLeft' && this.hasPreviousStudent()) {
      event.preventDefault();
      this.selectPreviousStudent();
    }
  }

  /** Moves the drawer and the grid behind it together, so closing it lands on the same student. */
  private selectStudentAt(index: number): void {
    const row = this.visibleRows()[index];
    if (!row) {
      return;
    }
    this.page.set(Math.floor(index / this.pageSize));
    this.selectedStudentId.set(row.student.userId);
  }

  retryBreakdown(): void {
    this.breakdown.reload();
  }

  /** Attempt the professor chose to cancel; the modal owns the reason until it confirms. */
  readonly annulTarget = signal<AttemptAnnulmentTarget | null>(null);
  readonly annulSaving = signal(false);
  readonly annulError = signal('');

  openAnnulAttempt(target: AttemptAnnulmentTarget): void {
    this.annulError.set('');
    this.annulTarget.set(target);
  }

  closeAnnulAttempt(): void {
    if (this.annulSaving()) return;
    this.annulTarget.set(null);
    this.annulError.set('');
  }

  confirmAnnulAttempt(reason: string): void {
    const target = this.annulTarget();
    const cohortId = this.cohortId();
    if (!target || !cohortId || this.annulSaving()) return;
    this.annulSaving.set(true);
    this.annulError.set('');
    this.attempts
      .annul({ challengeId: target.challengeId, cohortId }, target.attemptId, reason)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.annulSaving.set(false);
          this.annulTarget.set(null);
          this.toast.success(this.i18n.t('courses.grades.annul.done'));
          // The attempt stays in the history as CANCELLED.
          this.breakdown.reload();
          this.gradebook.reload();
        },
        error: (err: unknown) => {
          this.annulSaving.set(false);
          this.annulError.set(
            userErrorMessage(err, this.i18n, this.i18n.t('courses.grades.annul.failed')),
          );
          // A 409 means the attempt closed meanwhile: the stale Cancel button must go away.
          if (httpStatusOf(err) === 409) this.breakdown.reload();
        },
      });
  }

  /** Downloads what the professor is looking at: every page of the current filters. */
  exportCsv(): void {
    const id = this.cohortId();
    const rows = this.shownRows();
    if (!id || !rows.length) {
      return;
    }
    const t = (key: string): string => this.i18n.t('courses.grades.' + key);
    const csv = gradebookCsv(
      this.shownColumns(),
      rows,
      {
        student: t('table.student'),
        studentNumber: t('csv.studentNumber'),
        final: t('table.final'),
        status: t('table.status'),
        cellState: Object.fromEntries(
          CELL_STATES.map(state => [state, t('cell.' + state)]),
        ) as Record<GradeCellState, string>,
        courseStatus: Object.fromEntries(
          COURSE_STATUSES.map(status => [status, t('status.' + status)]),
        ) as Record<CourseGradeStatus, string>,
      },
      this.i18n.locale(),
    );
    this.exportService.saveBlob(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      this.i18n.t('courses.grades.export.fileName', { id }),
    );
    this.toast.success(this.i18n.t('courses.grades.export.done', { count: rows.length }));
  }

  /** Opens the submission tracking of a challenge for this cohort. */
  openSubmissions(challengeId: string): void {
    const cohortId = this.cohortId();
    if (cohortId) {
      void this.router.navigate(['/challenges', challengeId, 'tracking'], {
        queryParams: { cohortId },
      });
    }
  }

  retry(): void {
    this.gradebook.reload();
  }

  clearFilters(): void {
    this.search.set(NO_GRADEBOOK_FILTERS.search);
    this.groupId.set('');
    this.setChallengeFilter('');
  }

  /** Keeps the URL in step with the filter, so a reload or a shared link lands on the same view. */
  setChallengeFilter(challengeId: string): void {
    // Setting the same value again would only add a navigation nobody asked for.
    if (challengeId === this.challengeFilter()) return;
    this.challengeFilter.set(challengeId);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { challengeId: challengeId || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** A page change keeps keyboard and screen reader users at the top of the new results. */
  focusResults(): void {
    this.results()?.nativeElement.focus();
  }
}
