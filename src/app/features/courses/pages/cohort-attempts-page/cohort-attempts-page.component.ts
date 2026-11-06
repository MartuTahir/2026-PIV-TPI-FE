import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericDrawer,
  GenericEmptyState,
  GenericIcon,
  GenericItemIcon,
  GenericPopover,
  GenericSelect,
  GenericPagination,
  GenericSearchField,
  GenericSelectOption,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  persistViewMode,
  readPersistedViewMode,
} from '../../../challenges/utils/persisted-view-mode.util';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGradesService } from '../../data-access/cohort-grades.service';
import {
  CourseGradeBreakdown,
  CourseGradeChallenge,
  GradeCellState,
} from '../../data-access/cohort-grades.models';
import { formatGradeScore, gradeCellState } from '../../data-access/cohort-grades.view';
import { CohortGradeBreakdownComponent } from '../../ui/cohort-grade-breakdown/cohort-grade-breakdown.component';
import { StudentAttemptsTableComponent } from '../../ui/student-attempts-table/student-attempts-table.component';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

const VIEW_KEY = 'tpi.view.courses.myAttempts';
const ALL = 'ALL';
const STATE_FILTERS: GradeCellState[] = ['passed', 'failed', 'pendingCorrection', 'inProgress'];
const TYPE_FILTERS = ['THEORETICAL', 'PRACTICAL'] as const;

/** Start time identifies when an attempt was made, independently of later grading. */
function latestAttemptTime(challenge: CourseGradeChallenge): number {
  return challenge.attempts.reduce((latest, attempt) => {
    const date = attempt.startedAt ?? attempt.submittedAt ?? attempt.completedAt;
    const time = date ? Date.parse(date) : NaN;
    return Number.isFinite(time) ? Math.max(latest, time) : latest;
  }, 0);
}

/**
 * Course-scoped own history laid out like the professor gradebook: one row per challenge with
 * its counted score, rewards and attempts, and a drawer with only that challenge's attempts.
 */
@Component({
  selector: 'app-cohort-attempts-page',
  imports: [
    AnnouncePaginationDirective,
    OverlayFocusDirective,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericDrawer,
    GenericEmptyState,
    GenericIcon,
    GenericItemIcon,
    GenericPopover,
    GenericSelect,
    GenericPagination,
    GenericSearchField,
    GenericViewToggle,
    CohortGradeBreakdownComponent,
    StudentAttemptsTableComponent,
    TPipe,
  ],
  template: `
    <section #heading tabindex="-1" [attr.aria-label]="'courses.nav.myAttempts' | t">
      @if (state() === 'ready' && data(); as grade) {
        <dl class="course-summary">
          <div class="fact">
            <dt>
              {{
                (isClosed() ? 'courses.grades.breakdown.final' : 'courses.grades.breakdown.current')
                  | t
              }}
            </dt>
            <dd
              class="final"
              [class.passed]="grade.status === 'APPROVED'"
              [class.failed]="grade.status === 'FAILED'"
            >
              <generic-icon name="star" [size]="20" label="" />
              {{ finalLabel() ?? ('courses.grades.cellShort.notStarted' | t) }}
            </dd>
          </div>
          <div class="fact">
            <dt>{{ 'courses.grades.breakdown.status' | t }}</dt>
            <dd>
              @if (grade.status === 'FAILED') {
                <generic-badge tone="danger" size="sm">
                  {{ 'courses.grades.status.' + grade.status | t }}
                </generic-badge>
              } @else {
                <generic-badge tone="primary" size="sm">
                  {{ 'courses.grades.status.' + grade.status | t }}
                </generic-badge>
              }
            </dd>
          </div>
          <div class="fact">
            <dt>{{ 'courses.attempts.summary.xp' | t }}</dt>
            <dd class="reward" data-total="xp">
              <generic-item-icon kind="xp" [size]="24" />
              {{ totals().xp }}
            </dd>
          </div>
          <div class="fact">
            <dt>{{ 'courses.attempts.summary.coins' | t }}</dt>
            <dd class="reward" data-total="coins">
              <generic-item-icon kind="coin" [size]="24" />
              {{ totals().coins }}
            </dd>
          </div>
        </dl>
      }

      <div class="toolbar">
        <generic-search-field
          [label]="'myAttempts.search' | t"
          [placeholder]="'myAttempts.searchPlaceholder' | t"
          [clearLabel]="'myAttempts.clearSearch' | t"
          [value]="search()"
          (valueChange)="setSearch($event)"
        />
        <generic-popover
          [triggerLabel]="'common.filters.regionLabel' | t"
          [panelLabel]="'common.filters.regionLabel' | t"
          alignment="end"
          [(open)]="filtersOpen"
        >
          <span popoverTrigger class="filter-trigger">
            <generic-icon name="filter" [size]="18" label="" />
          </span>
          <div class="filters-panel">
            <generic-select
              [label]="'courses.attempts.filters.state' | t"
              [options]="stateOptions()"
              [value]="stateFilter()"
              (valueChange)="setStateFilter($event)"
            />
            <generic-select
              [label]="'courses.attempts.filters.type' | t"
              [options]="typeOptions()"
              [value]="typeFilter()"
              (valueChange)="setTypeFilter($event)"
            />
            <div class="filters-actions">
              <generic-button variant="secondary" size="sm" (click)="clearAttemptFilters()">
                {{ 'common.filters.clearSelection' | t }}
              </generic-button>
              <generic-button variant="secondary" size="sm" (click)="filtersOpen.set(false)">
                {{ 'common.actions.close' | t }}
              </generic-button>
            </div>
          </div>
        </generic-popover>
        <generic-button
          class="refresh-attempts"
          variant="quiet"
          size="md"
          [disabled]="history.isLoading()"
          (click)="history.reload()"
        >
          {{ 'courses.attempts.refresh' | t }}
        </generic-button>
        <generic-view-toggle
          size="control"
          [mode]="mode()"
          (modeChange)="setMode($event)"
          [groupLabel]="'myAttempts.view.label' | t"
          [cardsLabel]="'myAttempts.view.cards' | t"
          [cardsTitle]="'myAttempts.view.cards' | t"
          [listLabel]="'myAttempts.view.list' | t"
          [listTitle]="'myAttempts.view.list' | t"
        />
      </div>

      @switch (state()) {
        @case ('loading') {
          <app-cohort-grade-breakdown state="loading" [studentView]="true" />
        }
        @case ('error') {
          <app-cohort-grade-breakdown
            state="error"
            [studentView]="true"
            (retry)="history.reload()"
          />
        }
        @default {
          @if (!filtered().length) {
            <generic-empty-state
              [title]="(filtering() ? 'myAttempts.filteredTitle' : 'myAttempts.emptyTitle') | t"
              [description]="
                (filtering() ? 'myAttempts.filteredBody' : 'courses.attempts.emptyBody') | t
              "
            >
              @if (filtering()) {
                <generic-button action variant="secondary" (click)="clearFilters()">
                  {{ 'myAttempts.clearFilters' | t }}
                </generic-button>
              }
            </generic-empty-state>
          } @else {
            <app-student-attempts-table
              [challenges]="pageRows()"
              [cards]="mode() === 'cards'"
              [selectedChallengeId]="selectedId()"
              (selectionChange)="open($event)"
            />
          }
        }
      }

      @if (filtered().length > pageSize()) {
        <div class="pagination">
          <generic-pagination
            appAnnouncePagination
            [page]="page()"
            (pageChange)="setPage($event)"
            [pageSize]="pageSize()"
            [total]="filtered().length"
            [noun]="'courses.attempts.noun' | t"
            [showingLabel]="'common.pagination.showing' | t"
            [ofLabel]="'common.pagination.of' | t"
            [pageSizeLabel]="'common.pagination.pageSize' | t"
            [navLabel]="'common.pagination.nav' | t"
            [previousLabel]="'common.pagination.previous' | t"
            [nextLabel]="'common.pagination.next' | t"
            [pageLabel]="'common.pagination.page' | t"
          />
        </div>
      }
    </section>

    <generic-drawer
      side="right"
      size="xl"
      [open]="!!selected()"
      [title]="selected()?.title ?? ''"
      [subtitle]="'courses.attempts.drawer.subtitle' | t"
      [closeLabel]="'courses.attempts.drawer.close' | t"
      (closed)="close()"
    >
      @if (selectedBreakdown(); as single) {
        @if (selectedIndex() >= 0) {
          <div class="drawer-nav">
            <button
              type="button"
              genericButton
              variant="quiet"
              size="sm"
              iconOnly
              data-nav="previous"
              [disabled]="selectedIndex() <= 0"
              [attr.aria-label]="'courses.attempts.drawer.previous' | t"
              (click)="step(-1)"
            >
              <generic-icon name="arrow-left" [size]="16" label="" />
            </button>
            <span class="drawer-counter" aria-live="polite">
              {{ selected()?.title?.trim() || ('myAttempts.unknownTitle' | t) }}
            </span>
            <button
              type="button"
              genericButton
              variant="quiet"
              size="sm"
              iconOnly
              data-nav="next"
              [disabled]="selectedIndex() >= filtered().length - 1"
              [attr.aria-label]="'courses.attempts.drawer.next' | t"
              (click)="step(1)"
            >
              <generic-icon name="arrow-right" [size]="16" label="" />
            </button>
          </div>
        }
        <app-cohort-grade-breakdown
          state="ready"
          [breakdown]="single"
          [cohortId]="cohortId()"
          [studentView]="true"
          [showSummary]="false"
          [expandedChallengeId]="selectedId()"
        />
      }
    </generic-drawer>
  `,
  styleUrl: './cohort-attempts-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortAttemptsPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly i18n = inject(I18nPort);
  /** Challenge requested by the route; it opens the drawer once the history is loaded. */
  readonly challengeId = input<string>();
  readonly cohortId = computed(() => this.facade.cohort()?.id);
  readonly history = inject(CohortGradesService).ownBreakdown(this.cohortId);
  readonly data = computed(() => (this.history.hasValue() ? (this.history.value() ?? null) : null));
  readonly search = signal('');
  readonly filtersOpen = signal(false);
  readonly stateFilter = signal<string>(ALL);
  readonly typeFilter = signal<string>(ALL);
  readonly mode = signal<ViewMode>(readPersistedViewMode(VIEW_KEY, 'list'));
  readonly pageSize = computed(() => (this.mode() === 'cards' ? 6 : 8));

  readonly filtering = computed(
    () => !!this.search().trim() || this.stateFilter() !== ALL || this.typeFilter() !== ALL,
  );

  readonly filtered = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    const state = this.stateFilter();
    const type = this.typeFilter();
    return this.attempted().filter(
      challenge =>
        (!query || (challenge.title ?? '').toLocaleLowerCase().includes(query)) &&
        (state === ALL || gradeCellState(challenge) === state) &&
        (type === ALL || challenge.contentType === type),
    );
  });

  /** Challenge open in the drawer: the route's one until the student picks another or closes it. */
  readonly selectedId = linkedSignal<string | null>(() => this.challengeId() ?? null);

  readonly selectedIndex = computed(() =>
    this.filtered().findIndex(challenge => challenge.challengeId === this.selectedId()),
  );

  /** Challenges the student has attempted, before any search or filter: the list the page lists. */
  readonly attempted = computed(() =>
    (this.data()?.challenges ?? [])
      .filter(challenge => challenge.attempts.length > 0)
      .sort((a, b) => latestAttemptTime(b) - latestAttemptTime(a)),
  );

  /**
   * Challenge shown in the drawer, looked up among every attempted one rather than the filtered
   * list: the route opens its challenge whatever the filters, and a filter never closes the drawer
   * behind the student's back (the setters close it explicitly instead).
   */
  readonly selected = computed<CourseGradeChallenge | null>(() => {
    const id = this.selectedId();
    if (!id) return null;
    return this.attempted().find(challenge => challenge.challengeId === id) ?? null;
  });

  /** The course breakdown reduced to the open challenge, so the drawer lists only its attempts. */
  readonly selectedBreakdown = computed<CourseGradeBreakdown | null>(() => {
    const data = this.data();
    const challenge = this.selected();
    return data && challenge ? { ...data, challenges: [challenge] } : null;
  });

  readonly page = linkedSignal({
    source: () => ({ rows: this.filtered(), size: this.pageSize(), target: this.challengeId() }),
    computation: ({ rows, size, target }) => {
      const index = rows.findIndex(challenge => challenge.challengeId === target);
      return index >= 0 ? Math.floor(index / size) : 0;
    },
  });

  readonly pageRows = computed(() => {
    const start = this.page() * this.pageSize();
    return this.filtered().slice(start, start + this.pageSize());
  });

  readonly state = computed(() =>
    this.history.error() ? 'error' : this.history.isLoading() || !this.data() ? 'loading' : 'ready',
  );

  readonly isClosed = computed(() => {
    const status = this.data()?.status;
    return status === 'APPROVED' || status === 'FAILED';
  });

  readonly finalLabel = computed(() => {
    const data = this.data();
    return data ? formatGradeScore(data.finalScore, this.i18n.locale()) : null;
  });

  /** Experience and coins earned across every challenge of the course. */
  readonly totals = computed(() =>
    (this.data()?.challenges ?? []).reduce(
      (sum, challenge) => ({
        xp: sum.xp + Math.max(0, challenge.xpReward ?? challenge.xp ?? 0),
        coins: sum.coins + Math.max(0, challenge.coinsReward ?? challenge.coins ?? 0),
      }),
      { xp: 0, coins: 0 },
    ),
  );

  readonly stateOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: ALL, label: this.i18n.t('myAttempts.allStatuses') },
      ...STATE_FILTERS.map(state => ({
        value: state,
        label: this.i18n.t('courses.grades.cell.' + state),
      })),
    ];
  });

  readonly typeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: ALL, label: this.i18n.t('myAttempts.allTypes') },
      ...TYPE_FILTERS.map(type => ({
        value: type,
        label: this.i18n.t('myAttempts.types.' + type),
      })),
    ];
  });

  clearAttemptFilters(): void {
    this.setStateFilter(ALL);
    this.setTypeFilter(ALL);
  }

  private readonly heading = viewChild.required<unknown, ElementRef<HTMLElement>>('heading', {
    read: ElementRef,
  });

  constructor() {
    afterNextRender(() => this.heading().nativeElement.focus());
  }

  setMode(mode: ViewMode): void {
    this.mode.set(mode);
    persistViewMode(VIEW_KEY, mode);
  }

  setPage(page: number): void {
    this.page.set(page);
    this.heading().nativeElement.focus();
  }

  open(challengeId: string): void {
    this.selectedId.set(challengeId);
  }

  close(): void {
    this.selectedId.set(null);
  }

  /** Moves the drawer to the previous or next challenge and keeps its row on screen. */
  step(delta: number): void {
    const index = this.selectedIndex() + delta;
    const next = this.filtered()[index];
    if (!next) return;
    this.selectedId.set(next.challengeId);
    this.page.set(Math.floor(index / this.pageSize()));
  }

  setSearch(value: string): void {
    this.search.set(value);
    this.closeIfFilteredOut();
  }

  setStateFilter(value: string): void {
    this.stateFilter.set(value);
    this.closeIfFilteredOut();
  }

  setTypeFilter(value: string): void {
    this.typeFilter.set(value);
    this.closeIfFilteredOut();
  }

  /**
   * A filter that hides the open challenge closes its drawer for real, through {@link close}: left
   * selected, it would reopen by itself once the filter is cleared.
   */
  private closeIfFilteredOut(): void {
    if (this.selected() && this.selectedIndex() < 0) this.close();
  }

  clearFilters(): void {
    this.search.set('');
    this.stateFilter.set(ALL);
    this.typeFilter.set(ALL);
  }
}
