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
  GenericEmptyState,
  GenericButton,
  GenericPagination,
  GenericSearchField,
  GenericTitle,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import {
  persistViewMode,
  readPersistedViewMode,
} from '../../../challenges/utils/persisted-view-mode.util';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGradesService } from '../../data-access/cohort-grades.service';
import { CohortGradeBreakdownComponent } from '../../ui/cohort-grade-breakdown/cohort-grade-breakdown.component';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

const VIEW_KEY = 'tpi.view.courses.myAttempts';

/** Course-scoped own history, grouped by challenge; defaults to list for comparing attempts. */
@Component({
  selector: 'app-cohort-attempts-page',
  imports: [
    AnnouncePaginationDirective,
    GenericEmptyState,
    GenericButton,
    GenericPagination,
    GenericSearchField,
    GenericTitle,
    GenericViewToggle,
    CohortGradeBreakdownComponent,
    TPipe,
  ],
  template: `
    <section aria-labelledby="course-attempts-heading">
      <generic-title #heading id="course-attempts-heading" [level]="1" tabindex="-1">
        {{ 'courses.nav.myAttempts' | t }}
      </generic-title>
      <p>{{ 'courses.attempts.description' | t }}</p>
      <div class="toolbar">
        <generic-search-field
          [label]="'myAttempts.search' | t"
          [placeholder]="'myAttempts.searchPlaceholder' | t"
          [clearLabel]="'myAttempts.clearSearch' | t"
          [value]="search()"
          (valueChange)="search.set($event)"
        />
        <generic-view-toggle
          [mode]="mode()"
          (modeChange)="setMode($event)"
          [groupLabel]="'myAttempts.view.label' | t"
          [cardsLabel]="'myAttempts.view.cards' | t"
          [cardsTitle]="'myAttempts.view.cards' | t"
          [listLabel]="'myAttempts.view.list' | t"
          [listTitle]="'myAttempts.view.list' | t"
        />
      </div>
      <p role="status" aria-live="polite">
        @if (state() === 'ready') {
          {{ 'courses.attempts.count' | t: { count: filtered().length } }}
        }
      </p>
      @if (state() === 'ready' && !filtered().length) {
        <generic-empty-state
          [title]="(search() ? 'myAttempts.filteredTitle' : 'myAttempts.emptyTitle') | t"
          [description]="(search() ? 'myAttempts.filteredBody' : 'courses.attempts.emptyBody') | t"
        >
          @if (search()) {
            <generic-button action variant="secondary" (click)="search.set('')">
              {{ 'myAttempts.clearFilters' | t }}
            </generic-button>
          }
        </generic-empty-state>
      } @else {
        <app-cohort-grade-breakdown
          [state]="state()"
          [breakdown]="pageData()"
          [cohortId]="cohortId()"
          [studentView]="true"
          [cards]="mode() === 'cards'"
          [expandedChallengeId]="challengeId() ?? null"
          (retry)="history.reload()"
        />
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
  `,
  styleUrl: './cohort-attempts-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortAttemptsPageComponent {
  private readonly facade = inject(CohortContextFacade);
  readonly challengeId = input<string>();
  readonly cohortId = computed(() => this.facade.cohort()?.id);
  readonly history = inject(CohortGradesService).ownBreakdown(this.cohortId);
  readonly data = computed(() => (this.history.hasValue() ? this.history.value() : null));
  readonly search = signal('');
  readonly mode = signal<ViewMode>(readPersistedViewMode(VIEW_KEY, 'list'));
  readonly pageSize = computed(() => (this.mode() === 'cards' ? 6 : 8));
  readonly filtered = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    return (this.data()?.challenges ?? []).filter(
      challenge =>
        challenge.attempts.length > 0 &&
        (!query || challenge.title?.toLocaleLowerCase().includes(query)),
    );
  });
  readonly page = linkedSignal({
    source: () => ({ rows: this.filtered(), size: this.pageSize(), target: this.challengeId() }),
    computation: ({ rows, size, target }) => {
      const index = rows.findIndex(challenge => challenge.challengeId === target);
      return index >= 0 ? Math.floor(index / size) : 0;
    },
  });
  readonly pageData = computed(() => {
    const data = this.data();
    const start = this.page() * this.pageSize();
    return data
      ? { ...data, challenges: this.filtered().slice(start, start + this.pageSize()) }
      : null;
  });
  readonly state = computed(() =>
    this.history.error() ? 'error' : this.history.isLoading() || !this.data() ? 'loading' : 'ready',
  );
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
}
