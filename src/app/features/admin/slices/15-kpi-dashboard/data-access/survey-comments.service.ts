import { HttpContext } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { isCohortId } from '../../../data-access/course-lookup.service';

import { SurveyComment } from './survey-comments.models';

/** Comments asked for at once; T02 answers a plain list with no total, so a full page means "maybe more". */
export const COMMENTS_PAGE_SIZE = 20;

/**
 * Endpoint of the open comments of the survey of a cohort (T02, Cursos). T02 itself answers an empty
 * page until the survey is closed and enough students answered it, so the screen never decides it.
 *
 * @param cohortId cohort identifier
 * @returns the relative endpoint URL
 */
export const surveyCommentsEndpoint = (cohortId: string): string =>
  `/course/course-cohorts/${encodeURIComponent(cohortId)}/survey/analytics/comments`;

/** One item of the T02 answer; the id of the answer is read as a type only, and never kept. */
interface CommentItemResponse {
  answerId?: string;
  questionText?: string | null;
  textValue?: string | null;
}

/**
 * The items in a random order. T02 sends the comments newest first, and that order tells which
 * student answered last, so a page is mixed before it is shown.
 *
 * @param items items to mix
 * @returns a new array with the same items
 */
function shuffled<T>(items: readonly T[]): T[] {
  const mixed = [...items];
  for (let index = mixed.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [mixed[index], mixed[other]] = [mixed[other], mixed[index]];
  }
  return mixed;
}

/**
 * Open comments of the survey of one cohort, read page by page. Provide it where it is used, so the
 * comments live as long as that screen. It keeps what each comment says and the question, never
 * who or when (see {@link SurveyComment}).
 */
@Injectable()
export class SurveyCommentsService {
  private readonly http = inject(HttpGenericService);

  private cohortId: string | null = null;
  private nextPage = 0;
  private inFlight: Subscription | null = null;

  private readonly commentsState = signal<SurveyComment[]>([]);
  private readonly loadingState = signal(false);
  private readonly errorState = signal(false);
  private readonly moreState = signal(false);
  private readonly loadedState = signal(false);

  /** Comments read so far, each page mixed. */
  readonly comments = this.commentsState.asReadonly();

  /** Whether a page is on its way. */
  readonly isLoading = this.loadingState.asReadonly();

  /** Whether the last request failed. */
  readonly hasError = this.errorState.asReadonly();

  /** Whether the last page came full, so there may be another one. */
  readonly hasMore = this.moreState.asReadonly();

  /** Whether the first page of the cohort already arrived. */
  readonly hasLoaded = this.loadedState.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.inFlight?.unsubscribe());
  }

  /**
   * Starts over with a cohort: drops what was read and asks for its first page. An id that cannot
   * be a cohort id (T02 reads a cohort by UUID only) is not asked for.
   *
   * @param cohortId cohort identifier
   */
  load(cohortId: string): void {
    this.inFlight?.unsubscribe();
    this.cohortId = cohortId;
    this.nextPage = 0;
    this.commentsState.set([]);
    this.errorState.set(false);
    this.moreState.set(false);
    this.loadedState.set(false);
    this.loadingState.set(false);
    if (isCohortId(cohortId)) {
      this.requestNextPage();
    }
  }

  /** Asks for the page after the last one read, if the last one came full. */
  loadMore(): void {
    if (this.cohortId !== null && this.moreState() && !this.loadingState()) {
      this.requestNextPage();
    }
  }

  /** Asks again for the page that failed. */
  retry(): void {
    if (this.cohortId !== null && this.errorState() && !this.loadingState()) {
      this.requestNextPage();
    }
  }

  private requestNextPage(): void {
    const cohortId = this.cohortId;
    if (cohortId === null) {
      return;
    }
    this.loadingState.set(true);
    this.errorState.set(false);
    this.inFlight = this.http
      .get<CommentItemResponse[]>(surveyCommentsEndpoint(cohortId), {
        params: { page: this.nextPage, size: COMMENTS_PAGE_SIZE },
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .subscribe({
        next: items => this.accept(items ?? []),
        error: () => {
          this.loadingState.set(false);
          this.errorState.set(true);
        },
      });
  }

  private accept(items: CommentItemResponse[]): void {
    const read = items
      .map(item => ({ questionText: item.questionText ?? '', text: (item.textValue ?? '').trim() }))
      .filter(comment => comment.text !== '');
    this.commentsState.update(current => [...current, ...shuffled(read)]);
    this.moreState.set(items.length >= COMMENTS_PAGE_SIZE);
    this.nextPage++;
    this.loadedState.set(true);
    this.loadingState.set(false);
  }
}
