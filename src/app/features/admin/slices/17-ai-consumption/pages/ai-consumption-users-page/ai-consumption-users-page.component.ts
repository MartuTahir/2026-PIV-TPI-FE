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

import {
  GenericButton,
  GenericPagination,
  GenericTabs,
  GenericTabItem,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { ToastService } from '../../../../../../core/services/toast.service';

import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { UserLookupService } from '../../../../data-access/user-lookup.service';
import { CoursePickerComponent } from '../../../../ui/course-picker/course-picker.component';
import {
  ConsumptionRole,
  CourseBudget,
  CoursePool,
  USERS_MAX_PAGE_SIZE,
  UsersConsumption,
  UsersQuery,
  totalItemsOf,
} from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import { userNamesOf } from '../../data-access/ai-consumption-users-format';
import { ConsumptionProblem, toConsumptionProblem } from '../../data-access/consumption-error';
import { ProfessorDetail, professorDetailOf } from '../../data-access/professor-detail';
import { CoursePoolsComponent } from '../../ui/course-pools/course-pools.component';
import { ConsumptionStateComponent } from '../../ui/consumption-state/consumption-state.component';
import { EstimatedAmountsNoteComponent } from '../../ui/estimated-amounts-note/estimated-amounts-note.component';
import { ProfessorDetailDrawerComponent } from '../../ui/professor-detail-drawer/professor-detail-drawer.component';
import { ProfessorsTableComponent } from '../../ui/professors-table/professors-table.component';
import { SetCourseBudgetDrawerComponent } from '../../ui/set-course-budget-drawer/set-course-budget-drawer.component';
import { UsersTableComponent } from '../../ui/users-table/users-table.component';

/** Rows per page of both tabs: the kit's default and the size of every Backoffice table. */
export const USERS_PAGE_SIZE = 10;

/** Prefix of the ids that link the role tabs to their panels. */
const ROLE_TABS_PREFIX = 'ai-consumption-users-tabs';

/**
 * Container of the "Usuarios y total del curso" screen (Prompt 5, `[3.7.0]`). It switches between
 * the students and professors tabs, filters by an optional course picked by its name, pages through
 * the service and lets the ADMIN fix the total of a course from a drawer. Every request failure shows
 * in place with a retry when the failure is retryable (503 or no answer); an audited-away answer
 * is treated as an error, never as an empty page. All amounts stay exact decimal strings.
 */
@Component({
  selector: 'app-ai-consumption-users-page',
  standalone: true,
  imports: [
    CoursePickerComponent,
    CoursePoolsComponent,
    ConsumptionStateComponent,
    EstimatedAmountsNoteComponent,
    GenericButton,
    GenericPagination,
    GenericTabs,
    GenericTitle,
    ProfessorDetailDrawerComponent,
    ProfessorsTableComponent,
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
        <app-course-picker
          [label]="'admin.aiConsumption.users.courseFilter.label' | t"
          [allowAll]="true"
          [allLabel]="'admin.courseCatalog.allCourses' | t"
          [value]="courseCohortId() ?? ''"
          (valueChange)="onCourseChange($event)"
        />
      </div>
    </div>

    <app-estimated-amounts-note />

    <app-consumption-state
      [loading]="loading()"
      [problem]="viewDisabled() ? null : problem()"
      [empty]="viewDisabled() || isEmpty()"
      [emptyTitleKey]="
        viewDisabled()
          ? 'admin.aiConsumption.users.disabledTitle'
          : 'admin.aiConsumption.users.emptyTitle'
      "
      [emptyDescriptionKey]="
        viewDisabled()
          ? 'admin.aiConsumption.users.disabledDescription'
          : 'admin.aiConsumption.users.emptyDescription'
      "
      (retry)="reload()"
    >
      <p class="tpi-sr-only" aria-live="polite">
        @if (result(); as data) {
          {{
            'admin.aiConsumption.users.pager.page'
              | t: { number: data.page.number + 1, totalPages: data.page.totalPages }
          }}
        }
      </p>

      @if (result(); as data) {
        <div #listTop class="list" tabindex="-1">
          @if (role() === 'PROFESSOR') {
            <app-professors-table
              [professors]="data.items"
              [pageSize]="pageSize()"
              [courseNames]="courses.names()"
              [userNames]="userNames()"
              (detailRequested)="openDetail($event)"
            />
          } @else {
            <app-users-table
              [users]="data.items"
              [role]="role()"
              [pageSize]="pageSize()"
              [courseNames]="courses.names()"
              [userNames]="userNames()"
            />
          }
        </div>

        @if (data.page.totalPages > 1) {
          <div class="pager-row">
            <generic-pagination
              [noun]="pagerNounKey() | t"
              [page]="page()"
              [pageSize]="pageSize()"
              [pageSizeOptions]="[]"
              [total]="pageTotal()"
              [navLabel]="'admin.aiConsumption.users.pager.nav' | t"
              [previousLabel]="'admin.aiConsumption.users.pager.previous' | t"
              [nextLabel]="'admin.aiConsumption.users.pager.next' | t"
              [pageLabel]="'admin.aiConsumption.users.pager.pageButton' | t"
              [showingLabel]="'admin.aiConsumption.users.pager.showing' | t"
              [ofLabel]="'admin.aiConsumption.users.pager.of' | t"
              (pageChange)="setPage($event)"
            />
          </div>
        }
      }
    </app-consumption-state>

    <!-- The pools and the fix action stay outside the empty state: a course with no usage yet
         has no rows but still needs its budget set (Luciano's review point 5). -->
    <app-course-pools
      [pools]="pools()"
      [courseNames]="courses.names()"
      [disabled]="budgetSending()"
      (fixTotalRequested)="openBudget($event)"
    />

    <div class="budget-actions">
      @if (courseCohortId()) {
        <generic-button
          variant="primary"
          size="sm"
          [disabled]="budgetOpen() || budgetSending()"
          (click)="openBudget()"
        >
          {{ 'admin.aiConsumption.users.setBudget' | t }}
        </generic-button>
      }
    </div>

    <app-professor-detail-drawer
      [open]="detailUserId() !== null"
      [professorName]="detailName()"
      [detail]="detail()"
      [loading]="detailLoading()"
      [problem]="detailProblem()"
      [partial]="detailPartial()"
      [courseNames]="courses.names()"
      (closed)="closeDetail()"
      (retry)="reloadDetail()"
    />

    <app-set-course-budget-drawer
      [open]="budgetOpen()"
      [courseId]="budgetCourse()"
      [courseNames]="courses.names()"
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
      gap: var(--page-gap);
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
    .list:focus {
      outline: none;
    }
    .list:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 4px;
    }
    /* A plain block: the pager measures its own box to choose its layout, and a flex parent
       that shrinks it to its content makes it stack the page numbers vertically. */
    .pager-row {
      display: block;
    }
    .budget-actions {
      display: flex;
      justify-content: flex-end;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [CourseLookupService, UserLookupService],
})
export class AiConsumptionUsersPageComponent {
  private readonly service = inject(AiConsumptionService);
  private readonly i18n = inject(I18nPort);
  private readonly toasts = inject(ToastService);
  protected readonly courses = inject(CourseLookupService);
  private readonly userLookup = inject(UserLookupService);

  /** Names of the users of the page that users-service (T01) resolved, keyed by their id. */
  readonly userNames = computed(() => userNamesOf(this.userLookup.users()));

  /** Role of the tab on display; the query always sends it. */
  readonly role = signal<ConsumptionRole>('STUDENT');

  /** Id of the course the admin picked; null for every course. */
  readonly courseCohortId = signal<string | null>(null);

  /** Zero-based page of the current tab. */
  readonly page = signal(0);

  /** The current page of the users, always sent with a valid role and size.
   * `includeNonAi` stays false on purpose: the users of a course without AI consume nothing, so
   * listing them would only add rows that cannot spend budget. */
  readonly query = computed<UsersQuery>(() => ({
    role: this.role(),
    courseCohortId: this.courseCohortId() ?? undefined,
    includeNonAi: false,
    page: this.page(),
    size: this.pageSize(),
  }));

  private readonly usersResource = this.service.usersResource(() => this.query());

  /** Value of the current page; undefined while nothing answered (the state component waits). */
  readonly result = computed<UsersConsumption | undefined>(() =>
    this.usersResource.hasValue() ? this.usersResource.value() : undefined,
  );

  /** Rows across every page, for the pager summary. */
  readonly pageTotal = computed(() => {
    const page = this.result()?.page;
    return page ? totalItemsOf(page) : 0;
  });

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

  /** Tick that grows on every explicit reload, so the reset effect also runs on a retry. */
  private readonly reloadTick = signal(0);

  constructor() {
    // A new page (role, course, page number or a retry) replaces the server answer, so the local
    // overlay of a fixed total no longer applies to that page: it is dropped on the next request.
    effect(() => {
      void this.query();
      void this.reloadTick();
      this.poolsOverlay.set(new Map());
    });
    effect(() => {
      const data = this.result();
      const ids = new Set<string>();
      for (const pool of data?.coursePools ?? []) {
        if (pool.courseCohortId) {
          ids.add(pool.courseCohortId);
        }
      }
      for (const item of data?.items ?? []) {
        if (item.courseCohortId) {
          ids.add(item.courseCohortId);
        }
      }
      for (const course of this.detail()?.courses ?? []) {
        if (course.courseCohortId) {
          ids.add(course.courseCohortId);
        }
      }
      const budgetCourse = this.budgetCourse();
      if (budgetCourse) {
        ids.add(budgetCourse);
      }
      if (ids.size > 0) {
        untracked(() => this.courses.request(ids));
      }
      // llm-service only sends the id of each user; the name comes from users-service.
      const userIds = (data?.items ?? []).map(item => item.userId).filter(id => !!id);
      if (userIds.length > 0) {
        untracked(() => this.userLookup.request(userIds));
      }
    });
  }

  /** The failure of the last request, read for the shared state component. */
  readonly problem = computed<ConsumptionProblem | null>(() => {
    const error = this.usersResource.error();
    return error ? toConsumptionProblem(error) : null;
  });

  /**
   * The service answers 404 while `LLM_CONSUMPTION_USER_VIEW_ENABLED` is off, pending the privacy
   * decision: that is a closed view, not a failure to retry.
   */
  readonly viewDisabled = computed(() => this.problem()?.status === 404);

  /** Whether the answer has no rows at all: the shared component shows its empty state. */
  readonly isEmpty = computed(() => {
    if (this.usersResource.error()) {
      return false;
    }
    const value = this.result();
    return value === undefined || value.items.length === 0;
  });

  protected readonly roleTabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'STUDENT', label: this.i18n.t('admin.aiConsumption.users.studentsTab') },
      { id: 'PROFESSOR', label: this.i18n.t('admin.aiConsumption.users.professorsTab') },
    ];
  });

  /** Rows per page; the same on both tabs. */
  readonly pageSize = signal(USERS_PAGE_SIZE).asReadonly();

  /** Translation key of the noun the pager counts on the tab on display. */
  protected readonly pagerNounKey = computed(() =>
    this.role() === 'PROFESSOR'
      ? 'admin.aiConsumption.users.pager.professorsNoun'
      : 'admin.aiConsumption.users.pager.noun',
  );

  /** Start of the list, focused after a page change so keyboard users land on the new rows. */
  private readonly listTop = viewChild<ElementRef<HTMLElement>>('listTop');

  /** Professor whose detail drawer is open; null while it is closed. */
  readonly detailUserId = signal<string | null>(null);

  /**
   * Rows behind the detail: every professor row of the current course filter, in one request of
   * the largest page the service accepts. The contract has no filter by user, so the detail picks
   * the professor's rows out of it; it is only asked while the drawer is open.
   */
  private readonly detailQuery = computed<UsersQuery | undefined>(() =>
    this.detailUserId() === null
      ? undefined
      : {
          role: 'PROFESSOR',
          courseCohortId: this.courseCohortId() ?? undefined,
          includeNonAi: false,
          page: 0,
          size: USERS_MAX_PAGE_SIZE,
        },
  );

  private readonly detailResource = this.service.usersResource(() => this.detailQuery());

  /** Totals and breakdown of the professor on display; null until their rows answered. */
  readonly detail = computed<ProfessorDetail | null>(() => {
    const id = this.detailUserId();
    if (id === null || !this.detailResource.hasValue()) {
      return null;
    }
    const value = this.detailResource.value();
    const fromBatch = value ? professorDetailOf(value.items, id) : null;
    if (fromBatch || !this.detailPartial()) {
      return fromBatch;
    }
    // The professor sits past the rows one request brings: keep the totals of the rows the table
    // showed for them, instead of reporting that they consumed nothing. The drawer warns that the
    // answer was cut.
    return professorDetailOf(this.result()?.items ?? [], id);
  });

  /** Whether the rows of the detail are still loading. */
  readonly detailLoading = computed(() => this.detailResource.isLoading());

  /** The failure of the request of the detail, read for the shared state component. */
  readonly detailProblem = computed<ConsumptionProblem | null>(() => {
    const error = this.detailResource.error();
    return error ? toConsumptionProblem(error) : null;
  });

  /** Whether the service had more professor rows than one request brings. */
  readonly detailPartial = computed(() => {
    if (!this.detailResource.hasValue()) {
      return false;
    }
    const value = this.detailResource.value();
    return !!value && value.page.totalPages > 1;
  });

  /** Name of the professor on display, with the same fallback the table uses. */
  readonly detailName = computed(() => {
    this.i18n.lang();
    const id = this.detailUserId();
    if (id === null) {
      return '';
    }
    return this.userNames().get(id) ?? this.i18n.t('admin.aiConsumption.users.professors.unnamed');
  });
  protected readonly roleTabsPrefix = ROLE_TABS_PREFIX;

  readonly budgetOpen = signal(false);
  readonly budgetSending = signal(false);
  readonly budgetError = signal('');
  readonly budgetMinimum = signal<string | null>(null);
  readonly budgetCourse = signal('');

  /**
   * Opens the drawer over a course. The ADMIN picks it from its pool card (the card's "Fijar
   * total" emits the id); the page-wide action falls back to the course of the filter, or the
   * first pool of the page when there is no filter. It never opens while another submission is
   * in flight: an answer would close or error the wrong drawer (Máximo's review).
   *
   * @param courseId course to edit; omitted picks the filtered or the first one.
   */
  openBudget(courseId?: string): void {
    if (this.budgetSending()) {
      return;
    }
    const chosen = courseId ?? this.courseCohortId() ?? this.firstPoolCourse();
    this.budgetCourse.set(chosen);
    this.budgetMinimum.set(null);
    this.budgetError.set('');
    this.budgetOpen.set(true);
  }

  /** Course of the first pool of the current page, or an empty value when there is none. */
  private firstPoolCourse(): string {
    const data = this.result();
    return data?.coursePools[0]?.courseCohortId ?? '';
  }

  /** Closes the drawer. While a submission is in flight the drawer blocks its own dismissal
   * (`[dismissable]="!sending()"`), so the answer always lands in the drawer that sent it. */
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
        // The course is captured here, not read from the state: the ADMIN may open another card
        // while the request is in flight, and the answer must update the course it was sent to.
        this.applyBudget(course, updated);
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
   * @param course the course the request was sent to.
   * @param updated budget as the service returned it.
   */
  private applyBudget(course: string, updated: CourseBudget): void {
    const next = new Map(this.poolsOverlay());
    next.set(course, {
      courseCohortId: course,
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
    this.detailUserId.set(null);
  }

  /**
   * Opens the detail of a professor of the table.
   *
   * @param userId professor whose row the admin picked.
   */
  openDetail(userId: string): void {
    this.detailUserId.set(userId);
  }

  /** Closes the detail; the drawer gives the focus back to the button that opened it. */
  closeDetail(): void {
    this.detailUserId.set(null);
  }

  /** Asks again for the rows of the detail after a failure. */
  reloadDetail(): void {
    this.detailResource.reload();
  }

  /**
   * Filters the rows by the course the admin picked, and goes back to the first page.
   *
   * @param value id of the course picked; empty for every course.
   */
  onCourseChange(value: string): void {
    this.courseCohortId.set(value === '' ? null : value);
    this.page.set(0);
  }

  /**
   * Shows another page and moves the focus to the start of the list, so a keyboard or screen
   * reader user does not stay on a pager that now sits under different rows.
   *
   * @param page zero-based page to show.
   */
  setPage(page: number): void {
    this.page.set(page);
    this.listTop()?.nativeElement.focus();
  }

  /** Reads the current page again; the shared state component offers this after a failure. It
   * also asks again for the user names whose lookup failed (a 404 is final and is not repeated). */
  reload(): void {
    this.usersResource.reload();
    this.userLookup.retryFailed();
    this.reloadTick.update(tick => tick + 1);
  }
}
