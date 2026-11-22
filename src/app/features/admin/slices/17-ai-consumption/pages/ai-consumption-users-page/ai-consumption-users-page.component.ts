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

import { GenericPagination, GenericTabs, GenericTabItem, GenericTitle } from '@2026-p4-fe/ui';

import { PAGE_SIZE, PAGE_SIZE_OPTIONS, persistedPageSize } from '../../../../../../core/pagination';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';

import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { UserLookupService } from '../../../../data-access/user-lookup.service';
import { CoursePickerComponent } from '../../../../ui/course-picker/course-picker.component';
import {
  ConsumptionRole,
  CoursesConsumption,
  StudentCourseConsumption,
  UserConsumption,
  UsersConsumption,
} from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import { UsersSort, toConsumptionSort } from '../../data-access/users-sort';
import { userNamesOf } from '../../data-access/ai-consumption-users-format';
import { ConsumptionProblem, toConsumptionProblem } from '../../data-access/consumption-error';
import { ProfessorDetail, professorDetailOf } from '../../data-access/professor-detail';
import { ConsumptionPageHeadComponent } from '../../ui/consumption-page-head/consumption-page-head.component';
import { ConsumptionStateComponent } from '../../ui/consumption-state/consumption-state.component';
import { AI_CONSUMPTION_HELP_TOPICS } from '../../help-topics';
import { CoursesTableComponent } from '../../ui/courses-table/courses-table.component';
import { ProfessorDetailDrawerComponent } from '../../ui/professor-detail-drawer/professor-detail-drawer.component';
import { ProfessorsTableComponent } from '../../ui/professors-table/professors-table.component';
import { AnnouncePaginationDirective } from '../../../../../../core/a11y/pagination-announcer.directive';

/** Prefix of the ids that link the role tabs to their panels. */
const ROLE_TABS_PREFIX = 'ai-consumption-users-tabs';

/**
 * Container of the "Consumo por curso" screen (Prompt 5, `[3.7.0]`). It switches between
 * the courses and professors tabs and filters by an optional course picked by its name. The courses
 * tab shows one row per course with what its students consumed together, summed by llm-service: no
 * student is listed on its own. Each tab asks llm-service for one page at a time, sorted there by
 * the figure the admin picks on a header (highest consumption first until then, 4.119.0); the names
 * live in other services, so they do not sort. Every request failure shows
 * in place with a retry when the failure is retryable (503 or no answer); an audited-away answer
 * is treated as an error, never as an empty page. All amounts stay exact decimal strings.
 */
@Component({
  selector: 'app-ai-consumption-users-page',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    CoursePickerComponent,
    ConsumptionStateComponent,
    CoursesTableComponent,
    GenericPagination,
    GenericTabs,
    GenericTitle,
    HelpHintComponent,
    ConsumptionPageHeadComponent,
    ProfessorDetailDrawerComponent,
    ProfessorsTableComponent,
    TPipe,
  ],
  template: `
    <!-- What the screen shows and that its amounts are estimated live in the help beside the
         title, not in text under it. -->
    <app-consumption-page-head>
      <generic-title [level]="1">{{ 'admin.aiConsumption.users.title' | t }}</generic-title>
      <app-help-hint [topic]="help.courseUsage" />
      <div filters class="course-filter">
        <app-course-picker
          [label]="'admin.aiConsumption.users.courseFilter.label' | t"
          [labelHidden]="true"
          [allowAll]="true"
          [allLabel]="'admin.courseCatalog.allCourses' | t"
          [value]="courseCohortId() ?? ''"
          (valueChange)="onCourseChange($event)"
        />
      </div>
    </app-consumption-page-head>

    <div class="role-tabs">
      <generic-tabs
        [idPrefix]="roleTabsPrefix"
        [tabs]="roleTabs()"
        [activeId]="role()"
        (tabChange)="selectRole($event.id)"
      />
      <!-- What the open tab counts, and what only the other one does. -->
      <app-help-hint [title]="tabHelpTitle()" [steps]="tabHelpSteps()" />
    </div>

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
      @if (result()) {
        <div
          #listTop
          class="list"
          role="tabpanel"
          tabindex="-1"
          [id]="roleTabsPrefix + '-panel-' + role()"
          [attr.aria-labelledby]="roleTabsPrefix + '-tab-' + role()"
        >
          @if (role() === 'PROFESSOR') {
            <app-professors-table
              [professors]="pageItems()"
              [pageSize]="pageSize()"
              [courseNames]="courses.names()"
              [userNames]="userNames()"
              (detailRequested)="openDetail($event)"
              (sortChange)="setSort($event)"
            />
          } @else {
            <app-courses-table
              [courses]="coursePageItems()"
              [pageSize]="pageSize()"
              [courseNames]="courses.names()"
              (sortChange)="setSort($event)"
            />
          }
        </div>

        @if (pageTotal() > pageSizeOptions[0]) {
          <div class="pager-row">
            <generic-pagination
              appAnnouncePagination
              [noun]="pagerNounKey() | t"
              [page]="page()"
              [pageSize]="pageSize()"
              [pageSizeOptions]="pageSizeOptions"
              allowCustomPageSize
              [total]="pageTotal()"
              [pageSizeLabel]="'common.pagination.pageSize' | t"
              [navLabel]="'admin.aiConsumption.users.pager.nav' | t"
              [previousLabel]="'admin.aiConsumption.users.pager.previous' | t"
              [nextLabel]="'admin.aiConsumption.users.pager.next' | t"
              [pageLabel]="'admin.aiConsumption.users.pager.pageButton' | t"
              [showingLabel]="'admin.aiConsumption.users.pager.showing' | t"
              [ofLabel]="'admin.aiConsumption.users.pager.of' | t"
              (pageChange)="setPage($event)"
              (pageSizeChange)="setPageSize($event)"
            />
          </div>
        }
      }
    </app-consumption-state>

    <app-professor-detail-drawer
      [open]="detailUserId() !== null"
      [professorName]="detailName()"
      [detail]="detail()"
      [loading]="detailLoading()"
      [problem]="detailProblem()"
      [courseNames]="courses.names()"
      (closed)="closeDetail()"
      (retry)="reload()"
    />
  `,
  styleUrl: './ai-consumption-users-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [CourseLookupService, UserLookupService],
})
export class AiConsumptionUsersPageComponent {
  private readonly service = inject(AiConsumptionService);
  private readonly i18n = inject(I18nPort);
  protected readonly courses = inject(CourseLookupService);
  private readonly userLookup = inject(UserLookupService);

  protected readonly help = AI_CONSUMPTION_HELP_TOPICS;

  /** Names of the professors of the page that users-service (T01) resolved, keyed by their id. */
  readonly userNames = computed(() => userNamesOf(this.userLookup.users()));

  /** Role of the tab on display: `STUDENT` is the courses tab. The query always sends it. */
  readonly role = signal<ConsumptionRole>('STUDENT');

  /** Help of the open tab: what its rows add up, and what only the other tab counts. */
  readonly tabHelpTitle = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      this.role() === 'PROFESSOR'
        ? 'admin.aiConsumption.users.professorsTab'
        : 'admin.aiConsumption.users.coursesTab',
    );
  });

  readonly tabHelpSteps = computed(() => {
    this.i18n.lang();
    const tab = this.role() === 'PROFESSOR' ? 'professors' : 'students';
    return [1, 2].map(step => this.i18n.t(`admin.aiConsumption.users.tabHelp.${tab}.step${step}`));
  });

  /** Id of the course the admin picked; null for every course. */
  readonly courseCohortId = signal<string | null>(null);

  /** Zero-based page of the current tab. */
  readonly page = signal(0);

  /** Column and direction the admin picked on a header; null keeps the service order. */
  readonly sort = signal<UsersSort | null>(null);

  /** Rows per page; the same on both tabs. */
  readonly pageSize = persistedPageSize(PAGE_SIZE.dense);
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS.dense;

  /**
   * The page of the professors tab, sorted and paged by llm-service (4.119.0), so an arrow orders
   * every professor and only the rows on screen travel. `includeNonAi` stays false on purpose: the
   * users of a course without AI consume nothing, so listing them would only add empty rows.
   */
  private readonly professorsResource = this.service.usersPageResource(() =>
    this.role() === 'PROFESSOR'
      ? {
          role: 'PROFESSOR',
          courseCohortId: this.courseCohortId() ?? undefined,
          includeNonAi: false,
          page: this.page(),
          size: this.pageSize(),
          sort: toConsumptionSort(this.sort()),
        }
      : undefined,
  );

  /** The page of the courses tab: what the students of each course consumed together (4.119.0). */
  private readonly coursesResource = this.service.coursesPageResource(() =>
    this.role() === 'STUDENT'
      ? {
          courseCohortId: this.courseCohortId() ?? undefined,
          includeNonAi: false,
          page: this.page(),
          size: this.pageSize(),
          sort: toConsumptionSort(this.sort()),
        }
      : undefined,
  );

  /** The page of the tab on display; undefined while nothing answered or while switching tabs. */
  readonly result = computed<UsersConsumption | CoursesConsumption | undefined>(() => {
    const resource = this.role() === 'PROFESSOR' ? this.professorsResource : this.coursesResource;
    return resource.hasValue() ? resource.value() : undefined;
  });

  /** The professor rows of the page on screen, in the order llm-service sent them. */
  readonly pageItems = computed<UserConsumption[]>(() =>
    this.professorsResource.hasValue() ? (this.professorsResource.value()?.items ?? []) : [],
  );

  /** The course rows of the page on screen, in the order llm-service sent them. */
  readonly coursePageItems = computed<StudentCourseConsumption[]>(() =>
    this.coursesResource.hasValue() ? (this.coursesResource.value()?.items ?? []) : [],
  );

  /** Rows of the tab on display across every page, for the pager summary. */
  readonly pageTotal = computed(() => this.result()?.page.totalItems ?? 0);

  /** Pages of the current tab; the pager shows only past one. */
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.pageTotal() / this.pageSize())));

  /** Whether the rows of the tab on display are still loading. */
  readonly loading = computed(() =>
    this.role() === 'PROFESSOR'
      ? this.professorsResource.isLoading()
      : this.coursesResource.isLoading(),
  );

  constructor() {
    effect(() => {
      const data = this.result();
      const ids = new Set<string>();
      for (const item of data?.items ?? []) {
        if (item.courseCohortId) {
          ids.add(item.courseCohortId);
        }
      }
      if (ids.size > 0) {
        untracked(() => this.courses.request(ids));
      }
      // llm-service only sends the id of each user; the name comes from users-service. Only the
      // professors tab names its users, and only the ones of the page on screen: the courses tab
      // never shows a student.
      const userIds = this.pageItems()
        .map(item => item.userId)
        .filter(id => !!id);
      if (userIds.length > 0) {
        untracked(() => this.userLookup.request(userIds));
      }
    });
  }

  /** The failure of the last request of the tab on display, read for the shared state component. */
  readonly problem = computed<ConsumptionProblem | null>(() => {
    const error =
      this.role() === 'PROFESSOR' ? this.professorsResource.error() : this.coursesResource.error();
    return error ? toConsumptionProblem(error) : null;
  });

  /**
   * The service answers 404 while `LLM_CONSUMPTION_USER_VIEW_ENABLED` is off, pending the privacy
   * decision: that is a closed view, not a failure to retry.
   */
  readonly viewDisabled = computed(() => this.problem()?.status === 404);

  /** Whether the answer has no rows at all: the shared component shows its empty state. */
  readonly isEmpty = computed(() => {
    if (this.problem()) {
      return false;
    }
    const value = this.result();
    return value === undefined || value.page.totalItems === 0;
  });

  protected readonly roleTabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'STUDENT', label: this.i18n.t('admin.aiConsumption.users.coursesTab') },
      { id: 'PROFESSOR', label: this.i18n.t('admin.aiConsumption.users.professorsTab') },
    ];
  });

  /** Translation key of the noun the pager counts on the tab on display. */
  protected readonly pagerNounKey = computed(() =>
    this.role() === 'PROFESSOR'
      ? 'admin.aiConsumption.users.pager.professorsNoun'
      : 'admin.aiConsumption.users.pager.coursesNoun',
  );

  /** Start of the list, focused after a page change so keyboard users land on the new rows. */
  private readonly listTop = viewChild<ElementRef<HTMLElement>>('listTop');

  /** Professor whose detail drawer is open; null while it is closed. */
  readonly detailUserId = signal<string | null>(null);

  /**
   * Every row of the professor on display (`user_id`, 4.119.0), all their courses within the course
   * filter, so the detail never misses a course that sits on another page of the table.
   */
  private readonly detailResource = this.service.allUsersResource(() => {
    const userId = this.detailUserId();
    return userId === null
      ? undefined
      : {
          role: 'PROFESSOR',
          courseCohortId: this.courseCohortId() ?? undefined,
          includeNonAi: false,
          userId,
        };
  });

  /** Totals and breakdown of the professor on display. */
  readonly detail = computed<ProfessorDetail | null>(() => {
    const id = this.detailUserId();
    if (id === null || !this.detailResource.hasValue()) {
      return null;
    }
    return professorDetailOf(this.detailResource.value()?.items, id);
  });

  /** The detail reads its own rows, so it waits and fails with them. */
  readonly detailLoading = computed(() => this.detailResource.isLoading());
  readonly detailProblem = computed<ConsumptionProblem | null>(() => {
    const error = this.detailResource.error();
    return error ? toConsumptionProblem(error) : null;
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

  selectRole(role: string): void {
    const next: ConsumptionRole = role === 'PROFESSOR' ? 'PROFESSOR' : 'STUDENT';
    this.role.set(next);
    this.page.set(0);
    // The other tab draws its own table, with no arrow picked: the service order again.
    this.sort.set(null);
    this.detailUserId.set(null);
  }

  /**
   * Asks llm-service for the rows sorted by the column the admin picked on its header, and goes
   * back to the first page, where the smallest or largest now are.
   *
   * @param sort column and direction the table reported.
   */
  setSort(sort: UsersSort): void {
    this.sort.set(sort);
    this.page.set(0);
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
   * Changes the rows per page and goes back to the first page.
   *
   * @param size rows per page.
   */
  setPageSize(size: number): void {
    this.pageSize.set(size);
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

  /** Reads the rows again; the shared state component offers this after a failure. It
   * also asks again for the user names whose lookup failed (a 404 is final and is not repeated). */
  reload(): void {
    if (this.role() === 'PROFESSOR') {
      this.professorsResource.reload();
    } else {
      this.coursesResource.reload();
    }
    if (this.detailUserId() !== null) {
      this.detailResource.reload();
    }
    this.userLookup.retryFailed();
  }
}
