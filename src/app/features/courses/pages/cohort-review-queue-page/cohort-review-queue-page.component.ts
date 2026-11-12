import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { Subscription } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericEmptyState,
  GenericSelect,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTitle,
  type GenericSelectOption,
  type GenericTableAction,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { PAGE_SIZE, PAGE_SIZE_OPTIONS, persistedPageSize } from '../../../../core/pagination';
import {
  CourseIntegrityRow,
  similarityPercent,
} from '../../../challenges/practical-challenges/evidence/data-access/evidence-integrity';
import { IntegrityBoardService } from '../../../challenges/practical-challenges/evidence/data-access/integrity-board.service';
import {
  ReviewLevel,
  compareByAttention,
  reviewLevel,
  reviewRank,
  REVIEW_LEVELS,
} from '../../../challenges/practical-challenges/evidence/data-access/review-level';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGradesService } from '../../data-access/cohort-grades.service';

/** Attempts read per request: the first page paints quickly and the rest fills in behind it. */
const BATCH_SIZE = 25;

/** What the level filter can hold: a level, the two that need a look, or everything. */
export type LevelFilter = Exclude<ReviewLevel, 'normal'> | 'review';

/** Badge tone of each level. */
const LEVEL_TONES: Readonly<Record<ReviewLevel, 'neutral' | 'gold' | 'danger'>> = {
  normal: 'neutral',
  grave: 'gold',
  critical: 'danger',
};

/**
 * The submissions of one challenge in a course that deserve a look first. Each attempt has a level (normal,
 * grave or critical) from its signals to review and its highest similarity with another submission of the
 * course, and the list opens on the ones that need attention. The level only orders the review: it is not a
 * verdict, it has no score and it never touches the grade. Opening a row goes to the delivery of that attempt.
 */
@Component({
  selector: 'app-cohort-review-queue-page',
  imports: [
    GenericBadge,
    GenericButton,
    GenericEmptyState,
    GenericSelect,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericTitle,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="review-queue-heading">
      <header class="queue__head">
        <generic-title id="review-queue-heading" [level]="1">
          {{ 'courses.reviewQueue.title' | t }}
        </generic-title>
        <p class="queue__description" role="note">{{ 'courses.reviewQueue.description' | t }}</p>
      </header>
      @if (options().length === 0) {
        @if (gradebook.isLoading()) {
          <generic-skeleton variant="text" [lines]="2" />
        } @else {
          <generic-empty-state
            [title]="'courses.reviewQueue.noChallenges.title' | t"
            [description]="'courses.reviewQueue.noChallenges.description' | t"
          />
        }
      } @else {
        <div class="queue__filters">
          <generic-select
            [label]="'courses.reviewQueue.challenge' | t"
            [placeholder]="'courses.reviewQueue.choose' | t"
            [options]="options()"
            [value]="selected()"
            (valueChange)="choose($event)"
          />
          <generic-select
            [label]="'courses.reviewQueue.level.label' | t"
            [options]="levelOptions()"
            [value]="levelFilter()"
            (valueChange)="setLevelFilter($event)"
          />
        </div>
        @if (!selected()) {
          <generic-empty-state
            [title]="'courses.reviewQueue.pick.title' | t"
            [description]="'courses.reviewQueue.pick.description' | t"
          />
        } @else if (failed() && rows().length === 0) {
          <generic-empty-state
            [title]="'courses.reviewQueue.error.title' | t"
            [description]="'courses.reviewQueue.error.description' | t"
          >
            <generic-button action variant="secondary" (click)="load()">
              {{ 'common.actions.retry' | t }}
            </generic-button>
          </generic-empty-state>
        } @else if (loading() && rows().length === 0) {
          <generic-skeleton variant="text" [lines]="4" />
        } @else if (rows().length === 0) {
          <generic-empty-state
            [title]="'courses.reviewQueue.empty.title' | t"
            [description]="'courses.reviewQueue.empty.description' | t"
          />
        } @else {
          <p class="queue__status" role="status" aria-live="polite">
            {{
              (loading() ? 'courses.reviewQueue.countLoading' : 'courses.reviewQueue.count')
                | t: { shown: shownRows().length, total: rows().length }
            }}
          </p>
          @if (shownRows().length === 0) {
            <generic-empty-state
              [title]="'courses.reviewQueue.nothingToReview.title' | t"
              [description]="'courses.reviewQueue.nothingToReview.description' | t"
            />
          } @else {
            <generic-table
              [caption]="'courses.reviewQueue.caption' | t"
              [columns]="columns()"
              [rows]="tableRows()"
              rowKey="id"
              [(pageSize)]="tablePageSize"
              [pageSizeOptions]="pageSizeOptions"
              allowCustomPageSize
              [searchable]="true"
              [searchPlaceholder]="'courses.reviewQueue.search' | t"
              [emptyMessage]="'courses.reviewQueue.nothingToReview.title' | t"
              [actions]="actions()"
              [actionsHeader]="'courses.reviewQueue.actions' | t"
              actionsMode="buttons"
              (actionClick)="open($event.row)"
            >
              <ng-template genericTableCell="level" let-row>
                <generic-badge [tone]="tone(row['level'])">
                  {{ 'courses.reviewQueue.levels.' + levelOf(row['level']) | t }}
                </generic-badge>
              </ng-template>
            </generic-table>
          }
          @if (failed()) {
            <p class="queue__status" role="alert">{{ 'courses.reviewQueue.pageFailed' | t }}</p>
          }
          @if (truncated()) {
            <p class="queue__status" role="status">
              {{ 'courses.reviewQueue.truncated' | t: { count: rows().length } }}
            </p>
          }
        }
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    section {
      display: grid;
      gap: var(--space-3);
    }
    .queue__head {
      display: grid;
      gap: var(--space-1);
    }
    .queue__description,
    .queue__status {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
    .queue__filters {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(16rem, 22rem));
      gap: var(--space-3);
    }
  `,
})
export class CohortReviewQueuePageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly board = inject(IntegrityBoardService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  /** The challenge from the query string, so a reload or a shared link opens the same list. */
  readonly challengeId = input<string>();

  readonly cohortId = computed(() => this.facade.cohort()?.id);
  readonly gradebook = inject(CohortGradesService).gradebook(() => {
    const cohortId = this.cohortId();
    return cohortId ? { cohortId } : undefined;
  });

  readonly selected = linkedSignal(() => this.challengeId() ?? '');

  /** The list holds only the attempts that need a look: the grave and the critical ones. */
  readonly levelFilter = signal<LevelFilter>('review');

  /** The practical challenges of the course: the only ones that have an attempt to compare. */
  readonly options = computed<GenericSelectOption[]>(() =>
    (this.gradebook.value()?.columns ?? [])
      .filter(column => column.contentType !== 'THEORETICAL')
      .map(column => ({ value: column.challengeId, label: column.title })),
  );

  readonly levelOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (['review', 'critical', 'grave'] as const).map(value => ({
      value,
      label: this.i18n.t(`courses.reviewQueue.level.options.${value}`),
    }));
  });

  /** The name of each student of the course, to show it instead of the id the board carries. */
  private readonly studentNames = computed(
    () =>
      new Map((this.gradebook.value()?.students ?? []).map(s => [s.userId, s.fullName] as const)),
  );

  readonly tablePageSize = persistedPageSize(PAGE_SIZE.dense);
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS.dense;
  private readonly attempts = signal<readonly CourseIntegrityRow[]>([]);
  readonly loading = signal(false);
  readonly failed = signal(false);
  /** The list was cut before the last attempt: the board still had pages when the reading stopped. */
  readonly truncated = signal(false);
  private reading?: Subscription;

  /** Every attempt read so far, the most urgent first. */
  readonly rows = computed<readonly CourseIntegrityRow[]>(() =>
    [...this.attempts()].sort((left, right) =>
      compareByAttention(left, right, row => this.studentName(row)),
    ),
  );

  /** The attempts the filter lets through. */
  readonly shownRows = computed<readonly CourseIntegrityRow[]>(() => {
    const filter = this.levelFilter();
    return this.rows().filter(row => {
      const level = reviewLevel(row);
      return filter === 'review' ? level !== 'normal' : level === filter;
    });
  });

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`courses.reviewQueue.columns.${key}`);
    return [
      { key: 'student', header: header('student'), sortable: true },
      { key: 'level', header: header('level'), sortable: true },
      { key: 'signals', header: header('signals'), sortable: true, align: 'right' },
      { key: 'similarity', header: header('similarity'), sortable: true, align: 'right' },
      { key: 'status', header: header('status'), sortable: true },
    ];
  });

  readonly actions = computed<GenericTableAction[]>(() => {
    this.i18n.lang();
    return [{ id: 'open', label: this.i18n.t('courses.reviewQueue.open') }];
  });

  readonly tableRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return this.shownRows().map(row => ({
      id: row.attemptId,
      student: this.studentName(row),
      level: reviewRank(reviewLevel(row)),
      signals: row.priorityCount,
      similarity: row.maxSimilarity === null ? null : similarityPercent(row.maxSimilarity),
      status: this.i18n.t(
        row.submitted
          ? 'courses.reviewQueue.status.submitted'
          : 'courses.reviewQueue.status.inProgress',
      ),
    }));
  });

  constructor() {
    effect(() => {
      const cohort = this.cohortId();
      const challenge = this.selected();
      untracked(() => {
        this.reading?.unsubscribe();
        this.attempts.set([]);
        this.failed.set(false);
        this.loading.set(false);
        if (cohort && challenge) {
          this.load();
        }
      });
    });
    this.destroyRef.onDestroy(() => this.reading?.unsubscribe());
  }

  /** Picks a challenge and keeps it in the address, so a reload or a shared link opens the same list. */
  choose(challengeId: string): void {
    this.selected.set(challengeId);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { challengeId: challengeId || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  setLevelFilter(value: string): void {
    this.levelFilter.set(value as LevelFilter);
  }

  /** Reads the board page by page, adding each to the list as it arrives. */
  load(): void {
    const cohort = this.cohortId();
    const challenge = this.selected();
    if (!cohort || !challenge) return;
    this.reading?.unsubscribe();
    this.attempts.set([]);
    this.loading.set(true);
    this.failed.set(false);
    this.truncated.set(false);
    let more = false;
    this.reading = this.board.pages(cohort, challenge, BATCH_SIZE).subscribe({
      next: page => {
        more = page.nextCursor !== null;
        if (this.selected() === challenge) {
          this.attempts.update(rows => [...rows, ...page.attempts]);
        }
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
      complete: () => {
        this.truncated.set(more && this.selected() === challenge);
        this.loading.set(false);
      },
    });
  }

  /** The level a table cell stands for. */
  levelOf(rank: unknown): ReviewLevel {
    return REVIEW_LEVELS[Number(rank)] ?? 'normal';
  }

  tone(rank: unknown): 'neutral' | 'gold' | 'danger' {
    return LEVEL_TONES[this.levelOf(rank)];
  }

  /** Opens the delivery of the attempt of a row, keeping the course and the challenge for the way back. */
  open(row: GenericTableRow): void {
    const attemptId = String(row['id']);
    void this.router.navigate(['/challenges/practical/attempts', attemptId, 'review'], {
      queryParams: { challengeId: this.selected(), cohortId: this.cohortId() },
    });
  }

  private studentName(row: CourseIntegrityRow): string {
    return (
      (row.studentId ? this.studentNames().get(row.studentId) : undefined) ??
      row.studentId ??
      row.attemptId
    );
  }
}
