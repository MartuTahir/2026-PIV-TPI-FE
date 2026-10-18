import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericDrawer,
  GenericEmptyState,
  GenericPagination,
  GenericSelectOption,
  GenericSkeleton,
  GenericTitle,
  ToastService,
  ViewMode,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { BLOB_SAVER } from '../../data-access/blob-saver';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
import {
  CourseGradeBreakdown,
  CourseGradeStatus,
  GradeCellState,
  GradebookFilters,
  GradebookRow,
  GradebookSnapshot,
  GradebookStudent,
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
  BreakdownLoadState,
  CohortGradeBreakdownComponent,
} from '../../ui/cohort-grade-breakdown/cohort-grade-breakdown.component';
import { CohortGradesCardsComponent } from '../../ui/cohort-grades-cards/cohort-grades-cards.component';
import { CohortGradesTableComponent } from '../../ui/cohort-grades-table/cohort-grades-table.component';
import { CohortGradesToolbarComponent } from '../../ui/cohort-grades-toolbar/cohort-grades-toolbar.component';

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

/**
 * "Calificaciones" tab of a cohort: the read-only gradebook Motor computes for each student.
 * Defaults to the list view, since it is dense tabular data; the layout choice is remembered.
 * The whole cohort is loaded once and every filter, and the pagination, runs locally.
 * A student's breakdown opens in a drawer, keeping the grid in sight.
 */
@Component({
  selector: 'app-cohort-grades-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericDrawer,
    GenericEmptyState,
    GenericPagination,
    GenericSkeleton,
    GenericTitle,
    OverlayFocusDirective,
    CohortGradeBreakdownComponent,
    CohortGradesCardsComponent,
    CohortGradesTableComponent,
    CohortGradesToolbarComponent,
    TPipe,
  ],
  templateUrl: './cohort-grades-page.component.html',
  styleUrl: './cohort-grades-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGradesPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly gradesService = inject(CohortGradesService);
  private readonly groupsService = inject(CohortGroupsService);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly saveBlob = inject(BLOB_SAVER);

  private readonly results = viewChild<ElementRef<HTMLElement>>('results');

  private readonly cohortId = computed<string | undefined>(() => {
    const id = this.facade.cohort()?.id?.trim();
    return id?.length ? id : undefined;
  });

  readonly gradebook = this.gradesService.gradebook(() => {
    const cohortId = this.cohortId();
    return cohortId ? { cohortId } : undefined;
  });
  private readonly groups = this.groupsService.listGroups(() => this.cohortId());

  readonly search = signal('');
  readonly groupId = signal('');
  readonly status = signal('');
  readonly onlyPending = signal(false);
  readonly viewMode = signal<ViewMode>(readGradesView());
  readonly pageSize = signal(20);
  readonly pageSizeOptions = [10, 20];

  /** Remembers the layout as a UI preference (never a token, so storage is allowed). */
  private readonly rememberView = effect(() => storeGradesView(this.viewMode()));

  private readonly filters = computed<GradebookFilters>(() => ({
    search: this.search(),
    groupId: this.groupId() || null,
    status: (this.status() || null) as CourseGradeStatus | null,
    onlyPendingCorrection: this.onlyPending(),
  }));

  /** Changing a filter or the page size goes back to the first page; toggling the view does not. */
  readonly page = linkedSignal<unknown, number>({
    source: () => [this.filters(), this.pageSize()],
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
    const start = this.page() * this.pageSize();
    return this.visibleRows().slice(start, start + this.pageSize());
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

  readonly statusOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t('courses.grades.toolbar.allStatuses') },
      ...COURSE_STATUSES.map(value => ({
        value,
        label: this.i18n.t('courses.grades.status.' + value),
      })),
    ];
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

  readonly calculatedAt = computed<string | null>(() => {
    const raw = this.snapshot()?.matrix?.calculatedAt;
    const date = raw ? new Date(raw) : null;
    if (!date || Number.isNaN(date.getTime())) {
      return null;
    }
    const formatted = new Intl.DateTimeFormat(this.i18n.locale(), {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(date);
    return this.i18n.t('courses.grades.calculatedAt', { date: formatted });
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

  /** Student whose breakdown is open, or null when the drawer is closed. */
  readonly selectedStudentId = signal<string | null>(null);

  readonly selectedStudent = computed<GradebookStudent | null>(() => {
    const id = this.selectedStudentId();
    return id ? (this.snapshot()?.students.find(student => student.userId === id) ?? null) : null;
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

  readonly drawerSubtitle = computed<string>(() => {
    this.i18n.lang();
    const number = this.selectedStudent()?.studentNumber;
    return number
      ? this.i18n.t('courses.grades.table.studentNumber', { number })
      : this.i18n.t('courses.grades.table.noStudentNumber');
  });

  openBreakdown(studentId: string): void {
    this.selectedStudentId.set(studentId);
  }

  onDrawerOpenChange(open: boolean): void {
    if (!open) {
      this.selectedStudentId.set(null);
    }
  }

  retryBreakdown(): void {
    this.breakdown.reload();
  }

  /** Downloads what the professor is looking at: every page of the current filters. */
  exportCsv(): void {
    const id = this.cohortId();
    const rows = this.visibleRows();
    if (!id || !rows.length) {
      return;
    }
    const t = (key: string): string => this.i18n.t('courses.grades.' + key);
    const csv = gradebookCsv(
      this.columns(),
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
    this.saveBlob(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      this.i18n.t('courses.grades.export.fileName', { id }),
    );
    this.toast.show(this.i18n.t('courses.grades.export.done', { count: rows.length }), {
      tone: 'green',
    });
  }

  retry(): void {
    this.gradebook.reload();
  }

  clearFilters(): void {
    this.search.set(NO_GRADEBOOK_FILTERS.search);
    this.groupId.set('');
    this.status.set('');
    this.onlyPending.set(NO_GRADEBOOK_FILTERS.onlyPendingCorrection);
  }

  /** A page change keeps keyboard and screen reader users at the top of the new results. */
  focusResults(): void {
    this.results()?.nativeElement.focus();
  }
}
