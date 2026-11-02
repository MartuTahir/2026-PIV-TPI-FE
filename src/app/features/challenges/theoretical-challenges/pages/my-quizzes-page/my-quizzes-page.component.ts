import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericPagination,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { inlineErrors } from '../../../data-access/challenge-error-message';
import { challengeLoadErrorKey } from '../../../data-access/challenge-page-errors';
import { ChallengesService } from '../../../data-access/challenges.service';
import { Challenge } from '../../../types/challenge-response';
import { formatChallengeDate } from '../../../utils/challenge-authoring.util';
import { quizEditAvailability } from '../../../utils/quiz-edit-availability.util';
import { TheoryNavComponent } from '../../ui/theory-nav/theory-nav.component';
import { AnnouncePaginationDirective } from '../../../../../core/a11y/pagination-announcer.directive';

/** Page size of the professor's theoretical challenges. */
const PAGE_SIZE = 20;

/**
 * Professor-facing listing of the professor's own theoretical challenges,
 * the first tab of the theoretical area.
 */
@Component({
  selector: 'app-my-quizzes-page',
  imports: [
    AnnouncePaginationDirective,
    TheoryNavComponent,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericPagination,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericTitle,
    TPipe,
  ],
  template: `
    <app-theory-nav />
    <section class="quizzes-page" [attr.aria-busy]="resource.isLoading()">
      <header class="quizzes-header">
        <generic-title [level]="2">{{ 'myQuizzes.title' | t }}</generic-title>
      </header>

      <p class="tpi-sr-only" role="status">
        @if (resource.isLoading()) {
          {{ 'myQuizzes.searching' | t }}
        }
      </p>
      @if (resource.isLoading() && !resource.hasValue()) {
        <div class="quizzes-skeleton" aria-hidden="true">
          @for (row of skeletonRows; track row) {
            <generic-skeleton variant="text" [lines]="1" />
          }
        </div>
      } @else if (resource.error()) {
        <generic-callout tone="danger" [title]="'myQuizzes.loadFailedTitle' | t">
          <p>{{ loadErrorKey() | t }}</p>
          <generic-button variant="ghost" size="sm" (click)="resource.reload()">
            {{ 'myQuizzes.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else if (rows().length === 0) {
        <generic-empty-state
          [title]="'myQuizzes.emptyTitle' | t"
          [description]="'myQuizzes.emptyDescription' | t"
        />
      } @else {
        <div class="quizzes-table-container" [attr.aria-busy]="resource.isLoading()">
          <generic-card padding="none">
            <generic-table
              [caption]="'myQuizzes.title' | t"
              [columns]="columns()"
              [rows]="tableRows()"
              [searchable]="false"
              [pageSize]="tableRows().length"
            >
              <ng-template genericTableCell="title" let-value>
                <strong>{{ rowFor(value).title }}</strong>
              </ng-template>
              <ng-template genericTableCell="difficulty" let-value>
                {{ 'teacherCatalog.difficulties.' + rowFor(value).difficulty | t }}
              </ng-template>
              <ng-template genericTableCell="dueDate" let-value>
                {{ dueDateLabel(rowFor(value)) }}
              </ng-template>
              <ng-template genericTableCell="status" let-value>
                {{ 'teacherCatalog.statuses.' + rowFor(value).status | t }}
              </ng-template>
              <!-- ui-review: single primary navigation action (Abrir), not a multi-action row menu -->
              <ng-template genericTableCell="actions" let-value>
                <!-- ui-review: Angular @let template variable declaration, not user-facing text -->
                @let item = rowFor(value);
                <generic-button
                  variant="ghost"
                  size="sm"
                  [ariaLabel]="'myQuizzes.openNamed' | t: { title: item.title }"
                  (click)="openChallenge(item)"
                >
                  {{ 'myQuizzes.open' | t }}
                </generic-button>
                @if (canEditQuiz(item)) {
                  <generic-button
                    variant="secondary"
                    size="sm"
                    [ariaLabel]="'myQuizzes.editQuizNamed' | t: { title: item.title }"
                    (click)="editQuiz(item)"
                  >
                    {{ 'myQuizzes.editQuiz' | t }}
                  </generic-button>
                }
              </ng-template>
            </generic-table>
          </generic-card>
          @if (totalElements() > pageSize) {
            <generic-pagination
              appAnnouncePagination
              class="pager"
              [page]="page()"
              (pageChange)="page.set($event)"
              [pageSize]="pageSize"
              [pageSizeOptions]="[]"
              [total]="totalElements()"
              [noun]="'teacherCatalog.noun' | t"
              [navLabel]="'teacherCatalog.pagination' | t"
              [previousLabel]="'teacherCatalog.previous' | t"
              [nextLabel]="'teacherCatalog.next' | t"
              [pageLabel]="'teacherCatalog.page' | t"
              [showingLabel]="'common.pagination.showing' | t"
              [ofLabel]="'common.pagination.of' | t"
              [pageSizeLabel]="'common.pagination.pageSize' | t"
            />
          }
        </div>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }

      .quizzes-page {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: var(--page-gap);
        min-width: 0;
      }

      .quizzes-table-container {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-3);
        align-content: start;
        min-width: 0;
      }

      .quizzes-header {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-4);
        align-items: center;
        justify-content: space-between;
        min-width: 0;
      }

      generic-card,
      generic-table,
      .pager {
        display: block;
        min-width: 0;
        max-width: 100%;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyQuizzesPageComponent {
  private readonly service = inject(ChallengesService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);

  readonly pageSize = PAGE_SIZE;

  /** One placeholder row per quiz of a page while the first page loads. */
  readonly skeletonRows = Array.from({ length: PAGE_SIZE }, (_, index) => index);

  /** Zero-based page of the listing. */
  readonly page = signal(0);

  /** The professor's own theoretical challenges, one page at a time. */
  readonly resource = this.service.getChallengesResource(
    () => ({
      page: this.page(),
      size: PAGE_SIZE,
      type: 'THEORETICAL',
    }),
    // The callout below reports the failure, so the interceptor does not toast it as well.
    inlineErrors(),
  );

  /**
   * Key of the text the callout shows when the listing fails: one per cause, as the challenge
   * catalog and library do, so an expired session, a refusal, a service that is down and a
   * connection that dropped each say what happened and what to do next.
   */
  readonly loadErrorKey = computed(() => challengeLoadErrorKey(this.resource.error(), 'myQuizzes'));

  /** Challenges currently listed. */
  readonly rows = computed<Challenge[]>(() =>
    this.resource.error() ? [] : (this.resource.value()?.content ?? []),
  );

  /** Total of theoretical challenges across pages. */
  readonly totalElements = computed(() => this.resource.value()?.totalElements ?? 0);

  readonly tableRows = computed<GenericTableRow[]>(() =>
    this.rows().map(item => ({ id: item.id })),
  );

  private readonly rowMap = computed(() => new Map(this.rows().map(item => [item.id, item])));

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t('teacherCatalog.columns.' + key);
    return [
      { key: 'title', header: header('title') },
      { key: 'difficulty', header: header('difficulty') },
      { key: 'dueDate', header: header('dueDate') },
      { key: 'status', header: header('status') },
      { key: 'actions', header: header('actions'), align: 'right' },
    ];
  });

  /**
   * Resolves the challenge behind a table row.
   * @param row the table row, which only carries the challenge id
   * @returns the challenge listed in that row
   */
  rowFor(row: GenericTableRow): Challenge {
    return this.rowMap().get(String(row['id']))!;
  }

  /**
   * Formats the deadline of a challenge, or says it has none.
   * @param item the challenge to describe
   * @returns the localized deadline, or the "no due date" label
   */
  dueDateLabel(item: Challenge): string {
    if (!item.dueDate) {
      return this.i18n.t('teacherCatalog.noDueDate');
    }
    const unavailable = this.i18n.t('teacherCatalog.unavailableDate');
    return formatChallengeDate(item.dueDate, unavailable, unavailable, this.regionalFormat);
  }

  /**
   * Navigates to the detail of one challenge.
   * @param item the challenge to open
   */
  openChallenge(item: Challenge): void {
    void this.router.navigate(['/challenges', item.id]);
  }

  /**
   * Whether the quiz of a row can still be edited: an archived challenge has its quiz closed. The listing
   * only holds theoretical challenges, so the type needs no check here.
   * @param item the challenge of the row
   * @returns true when the "Edit quiz" action is offered
   */
  canEditQuiz(item: Challenge): boolean {
    return quizEditAvailability(item) === 'available';
  }

  /**
   * Opens the composer on the quiz the challenge already has; saving from there keeps the attempts' versions.
   * @param item the challenge whose quiz is edited
   */
  editQuiz(item: Challenge): void {
    void this.router.navigate(['/challenges/theoretical/authoring', item.id], {
      queryParams: { edit: 1, returnUrl: '/challenges/theoretical/quizzes' },
    });
  }
}
