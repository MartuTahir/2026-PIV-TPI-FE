import { HttpContext } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { isCohortId } from '../../../data-access/course-lookup.service';

import { SurveyComment } from './survey-comments.models';

/** Comments asked for per request, and shown per step; T02 answers a plain list with no total, so a full page means "maybe more". */
export const COMMENTS_PAGE_SIZE = 20;

/**
 * Most pages read for one cohort (1000 comments). shortcut: a cohort with more comments shows only the
 * newest ones, mixed; upgrade when T02 sends a total or an order that does not tell when.
 */
export const MAX_COMMENT_PAGES = 50;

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

/** Paged envelope returned by T02 after the paginated comments endpoint update. */
interface CommentPageResponse {
  content?: CommentItemResponse[];
  page?: number;
  totalPages?: number;
}

type CommentsApiResponse = CommentItemResponse[] | CommentPageResponse;

/** Normalizes both legacy array responses and Spring-paged responses from T02. */
function extractPage(response: CommentsApiResponse | null | undefined): {
  items: CommentItemResponse[];
  hasMore: boolean;
} {
  if (Array.isArray(response)) {
    return { items: response, hasMore: response.length >= COMMENTS_PAGE_SIZE };
  }
  const items = Array.isArray(response?.content) ? response.content : [];
  const hasMore =
    typeof response?.totalPages === 'number' && typeof response?.page === 'number'
      ? response.page + 1 < response.totalPages
      : items.length >= COMMENTS_PAGE_SIZE;
  return { items, hasMore };
}

/**
 * The items in a random order. T02 sends the comments newest first, and that order tells which
 * student answered last, so the whole list is mixed before any of it is shown: mixing each page
 * would still leave the first page as the newest ones.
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
 * Open comments of the survey of one cohort. It reads every page from T02 before showing anything,
 * then mixes the whole list once so the position of a comment says nothing about when it was
 * written. Client-side pagination then slices from that shuffled collection. Provide it where it
 * is used, so the comments live as long as that screen. It keeps what each comment says and the
 * question, never who or when (see {@link SurveyComment}).
 */
@Injectable()
export class SurveyCommentsService {
  private readonly http = inject(HttpGenericService);

  private cohortId: string | null = null;
  private nextPage = 0;
  private inFlight: Subscription | null = null;

  /** Everything read: in arrival order until the last page comes, mixed after. */
  private read: SurveyComment[] = [];

  private readonly commentsState = signal<SurveyComment[]>([]);
  private readonly loadingState = signal(false);
  private readonly errorState = signal(false);
  private readonly loadedState = signal(false);
  private readonly truncatedState = signal(false);

  /** All comments loaded for the cohort, shuffled as a whole once fetched. */
  readonly comments = this.commentsState.asReadonly();

  /** Whether pages are still being read from T02. */
  readonly isLoading = this.loadingState.asReadonly();

  /** Whether the last request failed. */
  readonly hasError = this.errorState.asReadonly();

  /** Whether every page of the cohort was read. */
  readonly hasLoaded = this.loadedState.asReadonly();

  /** Whether the page limit was reached with T02 still sending full pages, so older comments are left out. */
  readonly isTruncated = this.truncatedState.asReadonly();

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
    this.read = [];
    this.commentsState.set([]);
    this.errorState.set(false);
    this.loadedState.set(false);
    this.truncatedState.set(false);
    this.loadingState.set(false);
    if (isCohortId(cohortId)) {
      this.requestNextPage();
    }
  }

  /** Asks again for the page that failed, and goes on from there. */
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
      .get<CommentsApiResponse>(surveyCommentsEndpoint(cohortId), {
        params: { page: this.nextPage, size: COMMENTS_PAGE_SIZE },
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .subscribe({
        next: response => this.accept(response),
        error: () => {
          this.loadingState.set(false);
          this.errorState.set(true);
        },
      });
  }

  private accept(response: CommentsApiResponse | null | undefined): void {
    const { items, hasMore } = extractPage(response);
    const page = items
      .map(item => ({ questionText: item.questionText ?? '', text: (item.textValue ?? '').trim() }))
      .filter(comment => comment.text !== '');
    this.read.push(...page);
    this.nextPage++;
    if (hasMore && this.nextPage < MAX_COMMENT_PAGES) {
      this.requestNextPage();
      return;
    }
    this.truncatedState.set(hasMore);
    this.read = shuffled(this.read);
    this.commentsState.set(this.read);
    this.loadedState.set(true);
    this.loadingState.set(false);
  }
}
