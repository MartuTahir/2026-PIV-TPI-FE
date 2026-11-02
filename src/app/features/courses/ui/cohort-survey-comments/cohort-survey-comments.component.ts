import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  viewChild,
  viewChildren,
} from '@angular/core';

import {
  GenericButton,
  GenericButtonStyle,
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
  SURVEY_COMMENTS_SHUFFLE_NONCE,
  seededShuffle,
} from '../../data-access/cohort-survey-comments.models';

/** A "Ver más" whose page has not been settled yet: where the focus has to go once it is. */
interface PendingFocus {
  /** Index of the first comment the asked page would add. */
  readonly from: number;
  /** Pages on screen when it was asked. */
  readonly pageCount: number;
  /** Seed (cohort) it was asked for. */
  readonly seed: string;
}

/**
 * Free-text comments of the survey of a cohort, below the CSAT / NPS block of the summary tab.
 *
 * They are anonymous: only the text of each comment (and the question it answers) is drawn, never
 * who wrote it, the id of the answer or a date. Courses sends the newest first, so each page is
 * shuffled with a seed made of a random value of the session, the cohort and the page: the order
 * says nothing about when a comment arrived and still does not move while it is on screen. The
 * pages are appended with "Ver más" instead of the `GenericPagination` that
 * `docs/skills/list-views` asks for, because the Courses endpoint answers no total to build pages
 * from. The comments are never part of an export.
 */
@Component({
  selector: 'app-cohort-survey-comments',
  imports: [
    ErrorStateComponent,
    GenericButton,
    GenericButtonStyle,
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
  private readonly nonce = inject(SURVEY_COMMENTS_SHUFFLE_NONCE);

  readonly state = input.required<BlockState>();
  /** The comments of each page read, in the order Courses sent them. */
  readonly pages = input<readonly (readonly CohortSurveyComment[])[]>([]);
  /** The cohort: with the nonce of the session it fixes the order of each page. */
  readonly seed = input('');
  readonly forbidden = input(false);
  readonly hasMore = input(false);
  readonly loadingMore = input(false);
  readonly moreFailed = input(false);
  /** Retry of the failed read: the first page or the next one. */
  readonly retry = output<void>();
  readonly loadMore = output<void>();

  private readonly items = viewChildren<ElementRef<HTMLElement>>('comment');
  private readonly moreButton = viewChild<ElementRef<HTMLButtonElement>>('moreButton');
  private readonly moreRetry = viewChild<GenericButton>('moreRetry');
  private readonly endNote = viewChild<ElementRef<HTMLElement>>('endNote');

  /** The "Ver más" or retry the keyboard is waiting on; plain state, read only after rendering. */
  private pendingFocus: PendingFocus | null = null;

  /** Every page shuffled on its own, so a new page never reorders the comments already read. */
  protected readonly comments = computed<readonly CohortSurveyComment[]>(() =>
    this.pages().flatMap((page, index) =>
      seededShuffle(page, `${this.nonce}:${this.seed()}:${index}`),
    ),
  );

  /** The question the comments answer; Courses reads one text question per request. */
  protected readonly question = computed<string | null>(
    () => this.comments().find(comment => comment.questionText)?.questionText ?? null,
  );

  protected readonly showMore = computed(() => this.hasMore() && !this.moreFailed());

  /** A page after the first came back with nothing to read: the list is over. */
  protected readonly noMore = computed(() => {
    const pages = this.pages();
    return pages.length > 1 && pages[pages.length - 1].length === 0 && !this.hasMore();
  });

  constructor() {
    afterRenderEffect(() => this.settleFocus());
  }

  protected askMore(): void {
    if (this.loadingMore()) {
      return;
    }
    this.pendingFocus = {
      from: this.comments().length,
      pageCount: this.pages().length,
      seed: this.seed(),
    };
    this.loadMore.emit();
  }

  protected retryMore(): void {
    this.pendingFocus = {
      from: this.comments().length,
      pageCount: this.pages().length,
      seed: this.seed(),
    };
    this.retry.emit();
  }

  /**
   * Keeps the keyboard where the person can go on after "Ver más": on the first new comment, on
   * the retry when the page failed, or on the end of the list when the page came back empty. A
   * pending focus of another cohort (or of pages that are gone) is dropped.
   */
  private settleFocus(): void {
    const items = this.items();
    const pages = this.pages();
    const seed = this.seed();
    const failed = this.moreFailed();
    const loading = this.loadingMore();
    const pending = this.pendingFocus;
    if (!pending) {
      return;
    }
    if (pending.seed !== seed || pages.length < pending.pageCount) {
      this.pendingFocus = null;
      return;
    }
    if (items.length > pending.from) {
      items[pending.from].nativeElement.focus();
      this.pendingFocus = null;
      return;
    }
    if (failed) {
      this.moreRetry()?.focus();
      this.pendingFocus = null;
      return;
    }
    if (pages.length > pending.pageCount && !loading) {
      // The page brought nothing to read: the end of the list, or "Ver más" again, still focused.
      this.endNote()?.nativeElement.focus();
      this.pendingFocus = null;
      return;
    }
    // The retry that had the focus is gone while the page loads again: "Ver más" takes it.
    if (loading && document.activeElement === document.body) {
      this.moreButton()?.nativeElement.focus();
    }
  }
}
