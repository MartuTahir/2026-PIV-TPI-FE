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
  GenericEmptyState,
  GenericPagination,
  GenericSelectOption,
  GenericSkeleton,
  GenericTitle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
import {
  CourseGradeStatus,
  GradebookFilters,
  GradebookRow,
  GradebookSnapshot,
  NO_GRADEBOOK_FILTERS,
} from '../../data-access/cohort-grades.models';
import { CohortGradesService } from '../../data-access/cohort-grades.service';
import { filterGradebookRows, gradebookRows } from '../../data-access/cohort-grades.view';
import { readGradesView, storeGradesView } from '../../data-access/grades-view-preference';
import { CohortGradesCardsComponent } from '../../ui/cohort-grades-cards/cohort-grades-cards.component';
import { CohortGradesTableComponent } from '../../ui/cohort-grades-table/cohort-grades-table.component';
import { CohortGradesToolbarComponent } from '../../ui/cohort-grades-toolbar/cohort-grades-toolbar.component';

const COURSE_STATUSES: CourseGradeStatus[] = ['APPROVED', 'FAILED', 'IN_PROGRESS', 'NOT_STARTED'];

/** What the page shows instead of (or as) the gradebook. */
type GradebookView = 'loading' | 'error' | 'noChallenges' | 'noStudents' | 'filtered' | 'ready';

/**
 * "Calificaciones" tab of a cohort: the read-only gradebook Motor computes for each student.
 * Defaults to the list view, since it is dense tabular data; the layout choice is remembered.
 * The whole cohort is loaded once and every filter, and the pagination, runs locally.
 */
@Component({
  selector: 'app-cohort-grades-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericEmptyState,
    GenericPagination,
    GenericSkeleton,
    GenericTitle,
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
