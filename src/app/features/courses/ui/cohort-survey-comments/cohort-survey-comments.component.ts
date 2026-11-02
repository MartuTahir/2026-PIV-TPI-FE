import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  input,
  output,
  viewChildren,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { BlockState } from '../../../../core/utils/block-state';
import {
  CohortSurveyComment,
  seededShuffle,
} from '../../data-access/cohort-survey-comments.models';

/**
 * Free-text comments of the survey of a cohort, below the CSAT / NPS block of the summary tab.
 *
 * They are anonymous: only the text of each comment (and the question it answers) is drawn, never
 * who wrote it, the id of the answer or a date. Courses sends the newest first, so each page is
 * shuffled with a seed made of the cohort and the page: the order says nothing about when a comment
 * arrived and still does not move while it is on screen. "Ver más" appends the next page; the
 * comments are never part of an export.
 */
@Component({
  selector: 'app-cohort-survey-comments',
  imports: [
    ErrorStateComponent,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericSkeleton,
    TPipe,
  ],
  templateUrl: './cohort-survey-comments.component.html',
  styleUrl: './cohort-survey-comments.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortSurveyCommentsComponent {
  readonly state = input.required<BlockState>();
  /** The comments of each page read, in the order Courses sent them. */
  readonly pages = input<readonly (readonly CohortSurveyComment[])[]>([]);
  /** Seed of the order: the cohort, so the same page always shows in the same order. */
  readonly seed = input('');
  readonly forbidden = input(false);
  readonly hasMore = input(false);
  readonly loadingMore = input(false);
  readonly moreFailed = input(false);
  /** Retry of the failed read: the first page or the next one. */
  readonly retry = output<void>();
  readonly loadMore = output<void>();

  private readonly items = viewChildren<ElementRef<HTMLElement>>('comment');

  /** Index of the first comment of the page asked by "Ver más", to move the focus to it. */
  private focusFrom: number | null = null;

  /** Every page shuffled on its own, so a new page never reorders the comments already read. */
  protected readonly comments = computed<readonly CohortSurveyComment[]>(() =>
    this.pages().flatMap((page, index) => seededShuffle(page, `${this.seed()}:${index}`)),
  );

  /** The question the comments answer; Courses reads one text question per request. */
  protected readonly question = computed<string | null>(
    () => this.comments().find(comment => comment.questionText)?.questionText ?? null,
  );

  protected readonly showMore = computed(() => this.hasMore() && !this.moreFailed());

  constructor() {
    // Once the comments of the next page are drawn, the focus goes to the first of them, so the
    // button that disappears with the last page never leaves the keyboard at the top of the page.
    afterRenderEffect(() => {
      const items = this.items();
      if (this.focusFrom !== null && items.length > this.focusFrom) {
        items[this.focusFrom].nativeElement.focus();
        this.focusFrom = null;
      }
    });
  }

  protected askMore(): void {
    this.focusFrom = this.comments().length;
    this.loadMore.emit();
  }
}
