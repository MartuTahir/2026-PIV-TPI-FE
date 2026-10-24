import {
  ChangeDetectionStrategy,
  Component,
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
import { Router } from '@angular/router';

import {
  GenericButton,
  GenericEmptyState,
  GenericMenuItem,
  GenericPagination,
  GenericPopover,
  GenericStatusIcon,
  GenericSelectOption,
  GenericSkeleton,
  ToastService,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { BLOB_SAVER } from '../../data-access/blob-saver';
import { cohortExportFileName } from '../../data-access/cohort-export-file-name';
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
import { BreakdownLoadState } from '../../ui/cohort-grade-breakdown/cohort-grade-breakdown.component';
import { CohortGradesCardsComponent } from '../../ui/cohort-grades-cards/cohort-grades-cards.component';
import { CohortGradesTableComponent } from '../../ui/cohort-grades-table/cohort-grades-table.component';
import { CohortGradesToolbarComponent } from '../../ui/cohort-grades-toolbar/cohort-grades-toolbar.component';
import { CourseTabHeaderComponent } from '../../../../shared/ui/course-tab-header/course-tab-header.component';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

const PAGE_SIZE = 10;

/** The professor's manual correction queue, mounted inside the course shell. */
const correctionsUrl = (cohortId: string): string =>
  '/courses/' + encodeURIComponent(cohortId) + '/grades/corrections';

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
 * A student's breakdown opens under their row (or inside their card), keeping the grid in sight.
 */
// ui-review: the cards/list GenericViewToggle lives in CohortGradesToolbarComponent.
@Component({
  selector: 'app-cohort-grades-page',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    CourseTabHeaderComponent,
    GenericButton,
    GenericEmptyState,
    GenericPagination,
    GenericPopover,
    GenericStatusIcon,
    GenericSkeleton,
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
  private readonly permissions = inject(PermissionsService);
  private readonly router = inject(Router);

  private readonly results = viewChild<ElementRef<HTMLElement>>('results');

  readonly cohortId = computed<string | undefined>(() => {
    const id = this.facade.cohort()?.id?.trim();
    return id?.length ? id : undefined;
  });
  readonly studentId = input<string>();
  readonly challengeId = input<string>();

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
  private readonly groups = this.groupsService.listGroups(() => this.cohortId());

  readonly search = signal('');
  readonly groupId = signal('');
  readonly status = signal('');
  /** Section whose challenges are shown as columns, `''` for every section. */
  readonly sectionId = signal('');
  readonly viewMode = signal<ViewMode>(readGradesView());
  /** Fixed by the screen: the kit's pager no longer offers a page size select. */
  readonly pageSize = PAGE_SIZE;

  /** Remembers the layout as a UI preference (never a token, so storage is allowed). */
  private readonly rememberView = effect(() => storeGradesView(this.viewMode()));

  private readonly filters = computed<GradebookFilters>(() => ({
    search: this.search(),
    groupId: this.groupId() || null,
    status: (this.status() || null) as CourseGradeStatus | null,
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

  /** Indexes of the columns of the chosen section, so a long roadmap still fits the screen. */
  private readonly shownIndexes = computed<number[]>(() => {
    const sectionId = this.sectionId();
    return this.columns().flatMap((column, index) =>
      !sectionId || column.sectionId === sectionId ? [index] : [],
    );
  });

  readonly shownColumns = computed(() => this.shownIndexes().map(index => this.columns()[index]));

  /** The grid only drops columns: the final grade is still the whole course's. */
  readonly shownPageRows = computed<GradebookRow[]>(() => {
    const indexes = this.shownIndexes();
    return this.pageRows().map(row => ({ ...row, cells: indexes.map(index => row.cells[index]) }));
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

  /** Roadmap sections in order, each once. */
  readonly sectionOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const sections = new Map<string, string>();
    for (const column of this.columns()) {
      sections.set(column.sectionId, column.sectionName);
    }
    return [
      { value: '', label: this.i18n.t('courses.grades.toolbar.allSections') },
      ...Array.from(sections, ([value, label]) => ({ value, label })),
    ];
  });

  /**
   * TEMPORARY, while the challenges screen is retired: correcting stays reachable from here.
   * Both destinations are professor-only routes, so the shortcuts follow their own capability
   * rather than the wider authoring one.
   */
  private readonly canCorrect = computed(() => this.permissions.can('correctAttempts'));

  readonly correctionsLink = computed(() => {
    const cohortId = this.cohortId();
    return this.canCorrect() && cohortId ? correctionsUrl(cohortId) : null;
  });

  readonly submissionItems = computed<GenericMenuItem[]>(() =>
    this.canCorrect()
      ? this.columns().map(column => ({ id: column.challengeId, label: column.title }))
      : [],
  );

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

  /** Student whose breakdown is open, or null; a new filter or page closes it. */
  readonly selectedStudentId = linkedSignal<unknown, string | null>({
    source: () => [this.filters(), this.page()],
    computation: () => null,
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
      cohortExportFileName(
        this.i18n.t('courses.grades.export.fileName'),
        this.facade.cohort()?.courseBaseName,
      ),
    );
    this.toast.show(this.i18n.t('courses.grades.export.done', { count: rows.length }), {
      tone: 'green',
    });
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
    this.status.set('');
  }

  /** A page change keeps keyboard and screen reader users at the top of the new results. */
  focusResults(): void {
    this.results()?.nativeElement.focus();
  }
}
