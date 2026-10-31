import { HttpContext } from '@angular/common/http';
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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSelect,
  GenericSkeleton,
  GenericTable,
  GenericTitle,
  type GenericSelectOption,
  type GenericTableAction,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import {
  CourseIntegrity,
  CourseIntegrityRow,
  courseIntegrityEndpoint,
  similarityPercent,
  sortByPriority,
} from '../../../challenges/practical-challenges/evidence/data-access/evidence-integrity';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGradesService } from '../../data-access/cohort-grades.service';

/** Attempts read per page of the board; the backend accepts up to 100. */
const PAGE_SIZE = 100;

/** Rows the table shows per page. */
const TABLE_PAGE_SIZE = 25;

/**
 * The board of one challenge in a course: one row per attempt with how many signals to review it has, how
 * many say the evidence may be incomplete and its highest similarity with another submission of the
 * course, ordered by what to open first. It ranks attempts to look at; it has no score and no verdict,
 * and it says so. Opening a row goes to the evidence of that attempt.
 */
@Component({
  selector: 'app-cohort-integrity-page',
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSelect,
    GenericSkeleton,
    GenericTable,
    GenericTitle,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="course-integrity-heading">
      <generic-title id="course-integrity-heading" [level]="1">
        {{ 'courses.integrity.title' | t }}
      </generic-title>
      <p class="integrity__notice" role="note">{{ 'courses.integrity.notice' | t }}</p>
      @if (options().length === 0) {
        @if (gradebook.isLoading()) {
          <generic-skeleton variant="text" [lines]="2" />
        } @else {
          <generic-empty-state
            [title]="'courses.integrity.noChallenges.title' | t"
            [description]="'courses.integrity.noChallenges.description' | t"
          />
        }
      } @else {
        <generic-select
          [label]="'courses.integrity.challenge' | t"
          [placeholder]="'courses.integrity.choose' | t"
          [options]="options()"
          [(value)]="selected"
        />
        @if (!selected()) {
          <generic-empty-state
            [title]="'courses.integrity.pick.title' | t"
            [description]="'courses.integrity.pick.description' | t"
          />
        } @else if (failed() && rows().length === 0) {
          <generic-empty-state
            [title]="'courses.integrity.error.title' | t"
            [description]="'courses.integrity.error.description' | t"
          >
            <generic-button action variant="secondary" (click)="load()">
              {{ 'common.actions.retry' | t }}
            </generic-button>
          </generic-empty-state>
        } @else if (loading() && rows().length === 0) {
          <generic-skeleton variant="text" [lines]="4" />
        } @else if (rows().length === 0) {
          <generic-empty-state
            [title]="'courses.integrity.empty.title' | t"
            [description]="'courses.integrity.empty.description' | t"
          />
        } @else {
          <p role="status" aria-live="polite">
            {{ 'courses.integrity.count' | t: { count: rows().length } }}
          </p>
          <generic-table
            [caption]="'courses.integrity.caption' | t"
            [columns]="columns()"
            [rows]="tableRows()"
            rowKey="id"
            [pageSize]="tablePageSize"
            [searchable]="true"
            [searchPlaceholder]="'courses.integrity.search' | t"
            [emptyMessage]="'courses.integrity.empty.title' | t"
            [actions]="actions()"
            [actionsHeader]="'courses.integrity.actions' | t"
            actionsMode="buttons"
            (actionClick)="open($event.row)"
          />
          @if (failed()) {
            <generic-callout tone="warning">
              {{ 'courses.integrity.pageFailed' | t }}
            </generic-callout>
          }
          @if (hasMore()) {
            <generic-button variant="secondary" [disabled]="loading()" (click)="load()">
              {{ 'courses.integrity.loadMore' | t }}
            </generic-button>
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
    .integrity__notice {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
  `,
})
export class CohortIntegrityPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** The challenge from the query string, when the professor arrives from a link. */
  readonly challengeId = input<string>();

  readonly cohortId = computed(() => this.facade.cohort()?.id);
  readonly gradebook = inject(CohortGradesService).gradebook(() => {
    const cohortId = this.cohortId();
    return cohortId ? { cohortId } : undefined;
  });

  readonly selected = linkedSignal(() => this.challengeId() ?? '');

  /** The practical challenges of the course: the only ones that have an attempt to compare. */
  readonly options = computed<GenericSelectOption[]>(() =>
    (this.gradebook.value()?.columns ?? [])
      .filter(column => column.contentType !== 'THEORETICAL')
      .map(column => ({ value: column.challengeId, label: column.title })),
  );

  readonly tablePageSize = TABLE_PAGE_SIZE;
  private readonly pages = signal<readonly CourseIntegrity[]>([]);
  readonly loading = signal(false);
  readonly failed = signal(false);

  readonly rows = computed<readonly CourseIntegrityRow[]>(() =>
    sortByPriority(this.pages().flatMap(page => page.attempts)),
  );
  private readonly nextCursor = computed(() => {
    const pages = this.pages();
    return pages.length === 0 ? undefined : pages[pages.length - 1].nextCursor;
  });
  readonly hasMore = computed(() => {
    const cursor = this.nextCursor();
    return cursor !== undefined && cursor !== null;
  });

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'student', header: this.i18n.t('courses.integrity.columns.student'), sortable: true },
      {
        key: 'priority',
        header: this.i18n.t('courses.integrity.columns.priority'),
        sortable: true,
        align: 'right',
      },
      {
        key: 'review',
        header: this.i18n.t('courses.integrity.columns.review'),
        sortable: true,
        align: 'right',
        priority: 'secondary',
      },
      {
        key: 'integrity',
        header: this.i18n.t('courses.integrity.columns.integrity'),
        sortable: true,
        align: 'right',
        priority: 'secondary',
      },
      {
        key: 'similarity',
        header: this.i18n.t('courses.integrity.columns.similarity'),
        sortable: true,
        align: 'right',
      },
      {
        key: 'origin',
        header: this.i18n.t('courses.integrity.columns.origin'),
        sortable: true,
        priority: 'secondary',
      },
      { key: 'status', header: this.i18n.t('courses.integrity.columns.status'), sortable: true },
    ];
  });

  readonly actions = computed<GenericTableAction[]>(() => {
    this.i18n.lang();
    return [{ id: 'open', label: this.i18n.t('courses.integrity.open') }];
  });

  readonly tableRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return this.rows().map(row => ({
      id: row.attemptId,
      student: row.studentId ?? row.attemptId,
      priority: row.priorityCount,
      review: row.reviewSignalCount,
      integrity: row.integritySignalCount,
      similarity: row.maxSimilarity === null ? null : similarityPercent(row.maxSimilarity),
      origin: this.i18n.t(`courses.integrity.origin.${originKey(row.origin)}`),
      status: this.i18n.t(
        row.submitted
          ? 'courses.integrity.status.submitted'
          : 'courses.integrity.status.inProgress',
      ),
    }));
  });

  constructor() {
    effect(() => {
      const cohort = this.cohortId();
      const challenge = this.selected();
      untracked(() => {
        this.pages.set([]);
        this.failed.set(false);
        if (cohort && challenge) {
          this.load();
        }
      });
    });
  }

  /** Loads the first page of the selected challenge, or the one after the last loaded. */
  load(): void {
    const cohort = this.cohortId();
    const challenge = this.selected();
    const cursor = this.nextCursor();
    if (!cohort || !challenge || this.loading() || cursor === null) return;
    this.loading.set(true);
    this.failed.set(false);
    this.http
      .get<CourseIntegrity>(courseIntegrityEndpoint(cohort), {
        params: {
          challenge_id: challenge,
          limit: PAGE_SIZE,
          ...(cursor === undefined ? {} : { cursor }),
        },
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: page => {
          if (this.selected() === challenge) {
            this.pages.update(pages => [...pages, page]);
          }
          this.loading.set(false);
        },
        error: () => {
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }

  /** Opens the evidence of the attempt of a row, keeping the course context for the way back. */
  open(row: GenericTableRow): void {
    const attemptId = String(row['id']);
    const source = this.rows().find(candidate => candidate.attemptId === attemptId);
    void this.router.navigate(['/attempts', attemptId, 'evidence'], {
      queryParams: {
        cohortId: this.cohortId(),
        challengeId: this.selected(),
        ...(source?.studentId ? { studentId: source.studentId } : {}),
      },
    });
  }
}

/** Translation key suffix of where an attempt ran; an unknown value reads as unknown. */
function originKey(origin: string | null): string {
  if (origin === 'ENVIRONMENT') return 'environment';
  if (origin === 'LEGACY') return 'legacy';
  return 'unknown';
}
