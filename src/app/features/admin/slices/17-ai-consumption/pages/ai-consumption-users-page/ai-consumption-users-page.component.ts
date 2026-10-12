import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';

import { catchError, of } from 'rxjs';

import {
  GenericButton,
  GenericInput,
  GenericPagination,
  GenericTabs,
  GenericTabItem,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { ToastService } from '../../../../../../core/services/toast.service';

import { AdminUsersService } from '../../../../data-access/admin-users.service';

import {
  ConsumptionRole,
  CourseBudget,
  CoursePool,
  UsersConsumption,
  UsersQuery,
} from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import { ConsumptionProblem, toConsumptionProblem } from '../../data-access/consumption-error';
import { CoursePoolsComponent } from '../../ui/course-pools/course-pools.component';
import { ConsumptionStateComponent } from '../../ui/consumption-state/consumption-state.component';
import { EstimatedAmountsNoteComponent } from '../../ui/estimated-amounts-note/estimated-amounts-note.component';
import { SetCourseBudgetDrawerComponent } from '../../ui/set-course-budget-drawer/set-course-budget-drawer.component';
import { UsersTableComponent } from '../../ui/users-table/users-table.component';

/** Rows per page this screen asks for. It never changes: the admin reads one page at a time. */
const PAGE_SIZE = 50;

/** Prefix of the ids that link the role tabs to their panels. */
const ROLE_TABS_PREFIX = 'ai-consumption-users-tabs';

/**
 * Container of the "Usuarios y total del curso" screen (Prompt 5, `[3.7.0]`). It switches between
 * the students and professors tabs, filters by an optional course (a full UUID), pages through the
 * service and lets the ADMIN fix the total of a course from a drawer. Every request failure shows
 * in place with a retry when the failure is retryable (503 or no answer); an audited-away answer
 * is treated as an error, never as an empty page. All amounts stay exact decimal strings.
 */
@Component({
  selector: 'app-ai-consumption-users-page',
  standalone: true,
  imports: [
    CoursePoolsComponent,
    ConsumptionStateComponent,
    EstimatedAmountsNoteComponent,
    GenericButton,
    GenericInput,
    GenericPagination,
    GenericTabs,
    GenericTitle,
    SetCourseBudgetDrawerComponent,
    TPipe,
    UsersTableComponent,
  ],
  template: `
    <generic-title [level]="2">{{ 'admin.aiConsumption.users.title' | t }}</generic-title>
    <p class="lede">{{ 'admin.aiConsumption.users.subtitle' | t }}</p>

    <div class="toolbar">
      <div class="role-tabs">
        <generic-tabs
          [idPrefix]="roleTabsPrefix"
          [tabs]="roleTabs()"
          [activeId]="role()"
          (tabChange)="selectRole($event.id)"
        />
      </div>

      <div class="course-filter">
        <generic-input
          [label]="'admin.aiConsumption.users.courseFilter.label' | t"
          [placeholder]="'admin.aiConsumption.users.courseFilter.placeholder' | t"
          [value]="courseId()"
          [error]="courseError()"
          (valueChange)="onCourseChange($event)"
        />
        @if (courseId()) {
          <generic-button variant="ghost" size="sm" (click)="clearCourse()">
            {{ 'admin.aiConsumption.users.courseFilter.clear' | t }}
          </generic-button>
        }
      </div>
    </div>

    <app-estimated-amounts-note />

    <app-consumption-state
      [loading]="loading()"
      [problem]="problem()"
      [empty]="isEmpty()"
      [emptyTitleKey]="'admin.aiConsumption.users.emptyTitle'"
      [emptyDescriptionKey]="'admin.aiConsumption.users.emptyDescription'"
      (retry)="reload()"
    >
      @if (result(); as data) {
        <app-users-table
          [users]="data.items"
          [role]="role()"
          [pageSize]="pageSize"
          [directoryNames]="directoryNames()"
        />

        <div class="pager-row" aria-live="polite">
          <p class="pager-summary">
            {{
              'admin.aiConsumption.users.pager.summary'
                | t: { from: rangeFrom(), to: rangeTo(), total: data.page.totalElements }
            }}
          </p>
          <generic-pagination
            class="pager"
            [noun]="'admin.aiConsumption.users.pager.noun' | t"
            [page]="page()"
            [pageSize]="pageSize"
            [pageSizeOptions]="[]"
            [total]="data.page.totalElements"
            [navLabel]="'admin.aiConsumption.users.pager.nav' | t"
            [previousLabel]="'admin.aiConsumption.users.pager.previous' | t"
            [nextLabel]="'admin.aiConsumption.users.pager.next' | t"
            (pageChange)="setPage($event)"
          />
        </div>
      }
    </app-consumption-state>

    <!-- The pools and the fix action stay outside the empty state: a course with no usage yet
         has no rows but still needs its budget set (Luciano's review point 5). -->
    <app-course-pools
      [pools]="pools()"
      [courseNames]="courseNames()"
      (fixTotalRequested)="openBudgetFor($event)"
    />

    <div class="budget-actions">
      <generic-button
        variant="primary"
        size="sm"
        [disabled]="budgetOpen() || budgetSending()"
        (click)="openBudget()"
      >
        {{ 'admin.aiConsumption.users.setBudget' | t }}
      </generic-button>
    </div>

    <app-set-course-budget-drawer
      [open]="budgetOpen()"
      [courseId]="budgetCourse()"
      [sending]="budgetSending()"
      [submissionError]="budgetError()"
      [minimumUsd]="budgetMinimum()"
      (closed)="closeBudget()"
      (submitted)="saveBudget($event)"
    />
  `,
  styles: `
    :host {
      display: grid;
      gap: 1rem;
    }
    .lede {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: 1rem;
    }
    .role-tabs {
      flex: 1 1 auto;
    }
    .course-filter {
      display: flex;
      align-items: end;
      gap: 0.5rem;
    }
    .pager-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }
    .pager-summary {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
    .budget-actions {
      display: flex;
      justify-content: flex-end;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiConsumptionUsersPageComponent {
  private readonly service = inject(AiConsumptionService);
  private readonly adminUsers = inject(AdminUsersService);
  private readonly i18n = inject(I18nPort);
  private readonly toasts = inject(ToastService);

  /** Role of the tab on display; the query always sends it. */
  readonly role = signal<ConsumptionRole>('STUDENT');

  /** Course the admin typed, kept as-is for the field. */
  readonly courseId = signal('');

  /** Course a complete and valid UUID carries to the query. */
  readonly courseCohortId = signal<string | null>(null);

  /** Zero-based page of the current tab. */
  readonly page = signal(0);

  /** The current page of the users, always sent with a valid role and size. */
  readonly query = computed<UsersQuery>(() => ({
    role: this.role(),
    courseCohortId: this.courseCohortId() ?? undefined,
    includeNonAi: false,
    page: this.page(),
    size: PAGE_SIZE,
  }));

  private readonly usersResource = this.service.usersResource(() => this.query());

  /** Value of the current page; undefined while nothing answered (the state component waits). */
  readonly result = computed<UsersConsumption | undefined>(() =>
    this.usersResource.hasValue() ? this.usersResource.value() : undefined,
  );

  /** Whether the current page is still loading. */
  readonly loading = computed(() => this.usersResource.isLoading());

  /** Pools of the current page, with the local update the budget drawer made. */
  readonly pools = computed<CoursePool[]>(() => {
    const value: UsersConsumption | undefined = this.result();
    if (!value) {
      return [];
    }
    const updated = this.poolsOverlay();
    return value.coursePools.map(pool =>
      updated.has(pool.courseCohortId) ? updated.get(pool.courseCohortId)! : pool,
    );
  });

  /** Pools replaced right after the ADMIN fixed a total; an empty map leaves the page answer. */
  private readonly poolsOverlay = signal<ReadonlyMap<string, CoursePool>>(new Map());

  constructor() {
    // A new page (role, course, page number or a retry) replaces the server answer, so the local
    // overlay of a fixed total no longer applies to that page: it is dropped on the next request.
    effect(() => {
      this.query();
      this.poolsOverlay.set(new Map());
    });
  }

  /** The failure of the last request, read for the shared state component. */
  readonly problem = computed<ConsumptionProblem | null>(() => {
    const error = this.usersResource.error();
    return error ? toConsumptionProblem(error) : null;
  });

  /** Whether the answer has no rows at all: the shared component shows its empty state. */
  readonly isEmpty = computed(() => {
    if (this.usersResource.error()) {
      return false;
    }
    const value = this.result();
    return value === undefined || value.items.length === 0;
  });

  /** Names the directory resolved for the rows, by user id. */
  readonly directoryNames = computed(() => {
    const value: UsersConsumption | undefined = this.result();
    const ids = value?.items?.map(user => user.userId) ?? [];
    return directoryNameMap(this.usersByName() ?? [], ids);
  });

  /** Users the directory lists once; shared by every page of the screen. A directory failure
   * (403, 5xx or no network) degrades to an empty list, so the ids keep abbreviations and the
   * consumption table still renders: names are an ornament, never a gate. */
  private readonly usersByName = toSignal(
    this.adminUsers.listUsers().pipe(catchError(() => of([]))),
    { initialValue: [] },
  );

  /** First row of the page for the pager summary. */
  readonly rangeFrom = computed(() => (this.result() ? this.page() * PAGE_SIZE + 1 : 0));

  /** Last row of the page for the pager summary. */
  readonly rangeTo = computed(() => {
    const value = this.result();
    if (!value) {
      return 0;
    }
    const total = value.page.totalElements ?? 0;
    return Math.min((this.page() + 1) * PAGE_SIZE, total);
  });

  protected readonly roleTabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'STUDENT', label: this.i18n.t('admin.aiConsumption.users.studentsTab') },
      { id: 'PROFESSOR', label: this.i18n.t('admin.aiConsumption.users.professorsTab') },
    ];
  });

  protected readonly pageSize = PAGE_SIZE;
  protected readonly roleTabsPrefix = ROLE_TABS_PREFIX;

  readonly courseError = computed(() => {
    const id = this.courseId();
    return id && !isUuid(id) ? this.i18n.t('admin.aiConsumption.users.courseFilter.invalid') : '';
  });

  readonly budgetOpen = signal(false);
  readonly budgetSending = signal(false);
  readonly budgetError = signal('');
  readonly budgetMinimum = signal<string | null>(null);
  readonly budgetCourse = signal('');

  /**
   * Names the page knows for the pools; the consumption service never returns course names, and
   * the Courses feature is not wired here yet, so this stays empty and the cards abbreviate ids.
   */
  readonly courseNames = computed(() => new Map<string, string>());

  /**
   * Opens the drawer over a course. The ADMIN picks it from its pool card (the card's "Fijar
   * total" emits the id); the page-wide action falls back to the course of the filter, or the
   * first pool of the page when there is no filter.
   *
   * @param courseId course to edit; omitted picks the filtered or the first one.
   */
  openBudget(courseId?: string): void {
    const chosen = courseId ?? this.courseCohortId() ?? this.firstPoolCourse();
    this.budgetCourse.set(chosen);
    this.budgetMinimum.set(null);
    this.budgetError.set('');
    this.budgetOpen.set(true);
  }

  /** Opens the drawer for the course of the pool card the ADMIN clicked. */
  openBudgetFor(courseId: string): void {
    this.openBudget(courseId);
  }

  /** Course of the first pool of the current page, or an empty value when there is none. */
  private firstPoolCourse(): string {
    const data = this.result();
    return data?.coursePools[0]?.courseCohortId ?? '';
  }

  closeBudget(): void {
    this.budgetOpen.set(false);
    this.budgetError.set('');
  }

  /**
   * Sets the total of the chosen course. The 3.7.0 contract has not asked for an `Idempotency-Key`
   * on this `PUT` yet; the day it does, the submission connects `IdempotencyKeyTracker` (base) so a
   * retry of the same body reuses its key and a changed body issues a new one. On success the pool
   * is updated in place and a toast announces the change.
   *
   * @param payload total and reason, as the drawer validated them.
   */
  saveBudget(payload: { totalUsd: string; reason: string }): void {
    const course = this.budgetCourse();
    if (!course) {
      return;
    }
    const body = { totalUsd: payload.totalUsd, reason: payload.reason };
    this.budgetSending.set(true);
    this.budgetError.set('');
    this.budgetMinimum.set(null);
    this.service.setCourseBudget(course, body).subscribe({
      next: updated => {
        this.budgetSending.set(false);
        this.applyBudget(updated);
        this.budgetOpen.set(false);
        this.toasts.success(this.i18n.t('admin.aiConsumption.users.saved'));
      },
      error: (failure: unknown) => {
        this.budgetSending.set(false);
        const problem = toConsumptionProblem(failure);
        if (problem.status === 422 && problem.minimumUsd) {
          this.budgetMinimum.set(problem.minimumUsd);
          this.budgetError.set('');
        } else {
          this.budgetError.set(this.i18n.t('admin.aiConsumption.users.saveFailed'));
        }
      },
    });
  }

  /**
   * Replaces the pool of the course the ADMIN just updated, so the screen shows the new total
   * without asking for the whole page again.
   *
   * @param updated budget as the service returned it.
   */
  private applyBudget(updated: CourseBudget): void {
    const next = new Map(this.poolsOverlay());
    next.set(this.budgetCourse(), {
      courseCohortId: this.budgetCourse(),
      totalUsd: updated.totalUsd,
      allocatedUsd: updated.allocatedUsd,
      availableUsd: updated.availableUsd,
    });
    this.poolsOverlay.set(next);
  }

  selectRole(role: string): void {
    const next: ConsumptionRole = role === 'PROFESSOR' ? 'PROFESSOR' : 'STUDENT';
    this.role.set(next);
    this.page.set(0);
  }

  /**
   * Keeps the typed course; only a complete and valid UUID actually filters the rows.
   *
   * @param value course the admin typed.
   */
  onCourseChange(value: string): void {
    this.courseId.set(value);
    const trimmed = value.trim();
    this.courseCohortId.set(isUuid(trimmed) ? trimmed : null);
    this.page.set(0);
  }

  clearCourse(): void {
    this.courseId.set('');
    this.courseCohortId.set(null);
    this.page.set(0);
  }

  setPage(page: number): void {
    this.page.set(page);
  }

  /** Reads the current page again; the shared state component offers this after a failure. */
  reload(): void {
    this.usersResource.reload();
  }
}

/**
 * Whether a value is a valid UUID (any version); the course filter only sends complete ids.
 *
 * @param value text to check.
 * @returns true for a canonical UUID.
 */
export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim());
}

/**
 * Names of the users of a page, from the resolved directory. A professor has no allocation, but
 * the map only cares about the identity: the table decides how to print each field.
 *
 * @param users users the directory listed.
 * @param ids the ids present in the current page.
 * @returns a map from user id to a display name, keeping only the ids of the page.
 */
export function directoryNameMap(
  users: readonly { id: string; firstNames: string; lastNames: string }[],
  ids: readonly string[],
): Map<string, string> {
  const wanted = new Set(ids);
  const map = new Map<string, string>();
  for (const user of users) {
    if (wanted.has(user.id)) {
      map.set(user.id, `${user.firstNames} ${user.lastNames}`.trim());
    }
  }
  return map;
}
