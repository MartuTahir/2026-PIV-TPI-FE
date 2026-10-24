import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  GenericButton,
  GenericCard,
  GenericEmptyState,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CoursesService } from '../../../courses/data-access/courses.service';
import {
  RosterStudent,
  toCohortRosterPaginatedResponse,
} from '../../../courses/data-access/roster.models';
import { pickPageSize } from '../../data-access/page-size-menu';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

const PAGE_SIZES = [10, 25, 50];

/**
 * "Enabled students" of the professor profile, as in the redesign mock: the official
 * roster of one of the professor's courses, with search, a course picker, a cards/grid
 * switch and a pager. Read-only: the roster comes from the CSV import, and there is no
 * endpoint yet to add or remove a student one by one.
 *
 * It reads its own data, so it only makes requests where it is rendered (professors).
 */
@Component({
  selector: 'app-profile-students-panel',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    GenericButton,
    GenericCard,
    GenericEmptyState,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericSpinner,
    GenericTable,
    GenericViewToggle,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-card>
      <section class="panel" aria-labelledby="profile-students-title">
        <h2 id="profile-students-title">{{ 'profile.students.title' | t }}</h2>
        <p class="lead">{{ 'profile.students.lead' | t }}</p>

        @if (cohortsLoading()) {
          <generic-spinner size="sm" [label]="'profile.students.loading' | t" />
        } @else if (cohortsFailed()) {
          <generic-empty-state
            role="status"
            [title]="'profile.students.errorTitle' | t"
            [description]="'profile.students.errorDescription' | t"
          >
            <generic-button action variant="ghost" size="sm" (click)="retryCohorts()">
              {{ 'profile.students.retry' | t }}
            </generic-button>
          </generic-empty-state>
        } @else if (cohortOptions().length === 0) {
          <generic-empty-state
            [title]="'profile.students.noCourses' | t"
            [description]="'profile.students.noCoursesHint' | t"
          />
        } @else {
          <div class="filters">
            <generic-search-field
              class="search"
              size="md"
              [label]="'profile.students.searchLabel' | t"
              [placeholder]="'profile.students.searchPlaceholder' | t"
              [value]="search()"
              (valueChange)="onSearch($event)"
            />
            <generic-select
              class="course"
              [label]="'profile.students.course' | t"
              [options]="cohortOptions()"
              [value]="activeCohort()"
              (valueChange)="onCohort($event)"
            />
            <div class="view">
              <generic-view-toggle
                [mode]="mode()"
                (modeChange)="mode.set($event)"
                [groupLabel]="'profile.students.view' | t"
                [cardsLabel]="'profile.students.cards' | t"
                [cardsTitle]="'profile.students.cards' | t"
                [listLabel]="'profile.students.grid' | t"
                [listTitle]="'profile.students.grid' | t"
              />
            </div>
          </div>

          @if (rosterLoading()) {
            <generic-spinner size="sm" [label]="'profile.students.loadingRoster' | t" />
          } @else if (rosterFailed()) {
            <generic-empty-state
              role="status"
              [title]="'profile.students.errorTitle' | t"
              [description]="'profile.students.errorDescription' | t"
            >
              <generic-button action variant="ghost" size="sm" (click)="retryRoster()">
                {{ 'profile.students.retry' | t }}
              </generic-button>
            </generic-empty-state>
          } @else if (students().length === 0) {
            <div role="status">
              <generic-empty-state
                [description]="
                  (search().trim() ? 'profile.students.emptySearch' : 'profile.students.empty') | t
                "
              />
            </div>
          } @else {
            @if (mode() === 'cards') {
              <ul class="cards" role="list">
                @for (student of students(); track student.institutionalEmail) {
                  <li class="student-card">
                    <span class="tpi-initials" aria-hidden="true">{{ initialsOf(student) }}</span>
                    <div class="student-info">
                      <p class="student-name">{{ fullName(student) }}</p>
                      <p class="student-meta">{{ student.institutionalEmail }}</p>
                      <p class="student-meta tpi-num">
                        {{ 'profile.students.columns.legajo' | t }} {{ student.studentNumber }}
                      </p>
                    </div>
                  </li>
                }
              </ul>
            } @else {
              <generic-table
                [columns]="columns()"
                [rows]="rows()"
                [searchable]="false"
                [pageSize]="rows().length"
                [emptyMessage]="'profile.students.empty' | t"
              />
            }

            <generic-pagination
              appAnnouncePagination
              [total]="total()"
              [page]="page()"
              (pageChange)="page.set($event)"
              [pageSize]="pageSize()"
              (pageSizeChange)="setPageSize($event)"
              [pageSizeOptions]="pageSizeOptions"
              [pageSizeLabel]="'common.pagination.pageSize' | t"
              [noun]="'profile.students.noun' | t"
              [showingLabel]="'profile.students.showing' | t"
              [ofLabel]="'profile.students.of' | t"
              [navLabel]="'common.pagination.nav' | t"
              [previousLabel]="'common.pagination.previous' | t"
              [nextLabel]="'common.pagination.next' | t"
              [pageLabel]="'common.pagination.page' | t"
            />
          }
        }
      </section>
    </generic-card>
  `,
  styleUrl: './profile-students-panel.component.css',
})
export class ProfileStudentsPanelComponent {
  private readonly i18n = inject(I18nPort);
  private readonly courses = inject(CoursesService);

  protected readonly pageSizeOptions = [...PAGE_SIZES];

  private readonly cohortsResource = this.courses.getMyCohortsResource(
    () => 'ALL',
    () => 0,
    () => 100,
  );

  protected readonly search = signal('');
  protected readonly page = signal(0);
  protected readonly pageSize = signal(PAGE_SIZES[0]);
  protected readonly mode = signal<ViewMode>('list');
  private readonly selectedCohort = signal('');

  protected readonly cohortOptions = computed<GenericSelectOption[]>(() =>
    (this.cohortsResource.value()?.content ?? []).map(cohort => ({
      value: cohort.id,
      label: cohort.courseBaseName,
    })),
  );

  /** The roster is per course, so the first course is the default until another is picked. */
  protected readonly activeCohort = computed(
    () => this.selectedCohort() || (this.cohortOptions()[0]?.value ?? ''),
  );

  private readonly rosterResource = this.courses.getCohortRosterResource(
    () => this.activeCohort(),
    () => this.search(),
    () => this.page(),
    () => this.pageSize(),
  );

  private readonly roster = computed(() =>
    toCohortRosterPaginatedResponse(this.rosterResource.value()),
  );

  protected readonly students = computed(() => this.roster().data);
  protected readonly total = computed(() => this.roster().pagination.totalItems);

  protected readonly cohortsLoading = computed(
    () => this.cohortsResource.isLoading() && !this.cohortsResource.value(),
  );
  protected readonly cohortsFailed = computed(() => !!this.cohortsResource.error());
  protected readonly rosterLoading = computed(
    () => this.rosterResource.isLoading() && !this.rosterResource.value(),
  );
  protected readonly rosterFailed = computed(() => !!this.rosterResource.error());

  protected retryCohorts(): void {
    this.cohortsResource.reload();
  }

  protected retryRoster(): void {
    this.rosterResource.reload();
  }

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'fullName', header: this.i18n.t('profile.students.columns.student') },
      { key: 'institutionalEmail', header: this.i18n.t('profile.students.columns.email') },
      { key: 'studentNumber', header: this.i18n.t('profile.students.columns.legajo') },
    ];
  });

  protected readonly rows = computed<GenericTableRow[]>(() =>
    this.students().map(student => ({
      fullName: this.fullName(student),
      institutionalEmail: student.institutionalEmail,
      studentNumber: student.studentNumber ?? null,
    })),
  );

  protected onSearch(term: string): void {
    this.search.set(term);
    this.page.set(0);
  }

  protected setPageSize(requested: number): void {
    const size = pickPageSize(PAGE_SIZES, this.pageSize(), String(requested));
    if (size === null) return;
    this.pageSize.set(size);
    this.page.set(0);
  }

  protected onCohort(cohortId: string): void {
    this.selectedCohort.set(cohortId);
    this.page.set(0);
  }

  /**
   * Display name for a roster row. The unified padron may not carry names, so
   * it falls back to the institutional email to avoid rendering an empty cell.
   */
  protected fullName(student: RosterStudent): string {
    return (
      [student.firstName, student.lastName].filter(Boolean).join(' ').trim() ||
      student.institutionalEmail
    );
  }

  /** Two-letter avatar initials, derived from the name or the email local part. */
  protected initialsOf(student: RosterStudent): string {
    const source =
      [student.firstName, student.lastName].filter(Boolean).join(' ').trim() ||
      student.institutionalEmail;
    const initials = source
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(part => part[0])
      .join('');
    return initials.toUpperCase();
  }
}
