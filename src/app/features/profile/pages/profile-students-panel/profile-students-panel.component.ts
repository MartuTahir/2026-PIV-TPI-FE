import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  GenericCard,
  GenericDropdown,
  GenericEmptyState,
  GenericMenuItem,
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
import { pageSizeMenuItems, pickPageSize } from '../../data-access/page-size-menu';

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
    GenericCard,
    GenericDropdown,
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
            [title]="'profile.students.errorTitle' | t"
            [description]="'profile.students.errorDescription' | t"
          />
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
              [title]="'profile.students.errorTitle' | t"
              [description]="'profile.students.errorDescription' | t"
            />
          } @else if (students().length === 0) {
            <p class="empty" role="status">
              {{
                (search().trim() ? 'profile.students.emptySearch' : 'profile.students.empty') | t
              }}
            </p>
          } @else {
            <div class="toolbar">
              <generic-dropdown
                [label]="'profile.students.pageSizeButton' | t: { size: pageSize() }"
                align="right"
                [items]="sizeItems()"
                (itemSelect)="setPageSize($event)"
              />
            </div>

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
              [total]="total()"
              [page]="page()"
              (pageChange)="page.set($event)"
              [pageSize]="pageSize()"
              [noun]="'profile.students.noun' | t"
              [showingLabel]="'profile.students.showing' | t"
              [ofLabel]="'profile.students.of' | t"
            />
          }
        }
      </section>
    </generic-card>
  `,
  styles: `
    :host {
      display: block;
    }

    .lead {
      margin-bottom: 12px;
      font-size: var(--fs-ui);
      color: var(--text-muted);
    }

    .filters {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 14px;
    }

    .search {
      flex: 1 1 260px;
    }

    .course {
      flex: 0 1 260px;
    }

    /* Same height as the inputs next to it, so the toggle sits on their baseline. */
    .view {
      display: flex;
      align-items: center;
      min-height: 40px;
    }

    .toolbar {
      display: flex;
      justify-content: flex-end;
      margin-bottom: 8px;
    }

    .empty {
      padding: 18px 0;
      text-align: center;
      color: var(--text-muted);
    }

    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
      gap: 10px;
      margin: 0 0 14px;
      padding: 0;
      list-style: none;
    }

    .student-card {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px;
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-control);
      background: var(--bg-surface-alt);
    }

    .student-info {
      min-width: 0;
    }

    .student-name {
      overflow: hidden;
      font-size: var(--fs-small);
      font-weight: 700;
      color: var(--text-primary);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .student-meta {
      overflow: hidden;
      font-size: var(--fs-micro);
      color: var(--text-muted);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /*
     * Summary on the left, page buttons in the middle of the row (the empty third column keeps
     * them centred whatever the summary's width), a rem below the table.
     * TODO: drop this once GenericPagination supports this alignment natively.
     */
    :host ::ng-deep generic-pagination .tpi-pager {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 12px 24px;
      margin-top: 1rem;
    }

    :host ::ng-deep generic-pagination .tpi-pager-controls {
      grid-column: 2;
      justify-content: center;
    }

    @media (width <= 640px) {
      :host ::ng-deep generic-pagination .tpi-pager {
        grid-template-columns: 1fr;
      }

      :host ::ng-deep generic-pagination .tpi-pager-controls {
        grid-column: 1;
      }
    }
  `,
})
export class ProfileStudentsPanelComponent {
  private readonly i18n = inject(I18nPort);
  private readonly courses = inject(CoursesService);

  protected readonly sizeItems = computed<GenericMenuItem[]>(() =>
    pageSizeMenuItems(this.i18n, PAGE_SIZES, this.pageSize(), 'profile.students.pageSizeOption'),
  );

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

  protected setPageSize(item: GenericMenuItem): void {
    const size = pickPageSize(PAGE_SIZES, this.pageSize(), item.id);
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
