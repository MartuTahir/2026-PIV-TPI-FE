import { HttpContext } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';

import {
  COMMENTS_PAGE_SIZE,
  SurveyCommentsService,
  surveyCommentsEndpoint,
} from './survey-comments.service';

const COHORT = '3f2b8c1e-5a4d-4e6f-9a7b-1c2d3e4f5a6b';

/** A page of the T02 answer: `count` comments, each with the id of its answer, which must not travel on. */
const page = (count: number, from = 0): unknown[] =>
  Array.from({ length: count }, (_, index) => ({
    answerId: `answer-${from + index}`,
    questionText: '¿Qué mejorarías?',
    textValue: `Comentario ${from + index}`,
  }));

describe('SurveyCommentsService', () => {
  let get: ReturnType<typeof vi.fn>;
  let service: SurveyCommentsService;

  beforeEach(() => {
    get = vi.fn();
    TestBed.configureTestingModule({
      providers: [SurveyCommentsService, { provide: HttpGenericService, useValue: { get } }],
    });
    service = TestBed.inject(SurveyCommentsService);
  });

  const answer = (...pages: unknown[][]): void => {
    for (const items of pages) get.mockReturnValueOnce(of(items));
  };

  /** Query params of the n-th request made to T02. */
  const paramsOf = (call: number): unknown =>
    (get.mock.calls[call] as [string, { params: unknown }])[1].params;

  it('asks for the first page of the cohort comments without raising a global error toast', () => {
    answer(page(2));

    service.load(COHORT);

    const [endpoint, options] = get.mock.calls[0] as [
      string,
      { params: Record<string, number>; context: HttpContext },
    ];
    expect(endpoint).toBe(surveyCommentsEndpoint(COHORT));
    expect(endpoint).toBe(`/course/course-cohorts/${COHORT}/survey/analytics/comments`);
    expect(options.params).toEqual({ page: 0, size: COMMENTS_PAGE_SIZE });
    expect(options.context.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('keeps only the question and the text of each comment, never the id of the answer', () => {
    answer(page(2));

    service.load(COHORT);

    const comments = service.comments();
    expect(comments).toHaveLength(2);
    for (const comment of comments) {
      expect(Object.keys(comment).sort()).toEqual(['questionText', 'text']);
    }
    expect(JSON.stringify(comments)).not.toContain('answer-');
  });

  it('keeps every comment of a page, in whatever order it shows them', () => {
    answer(page(COMMENTS_PAGE_SIZE));

    service.load(COHORT);

    const texts = service
      .comments()
      .map(comment => comment.text)
      .sort();
    const expected = page(COMMENTS_PAGE_SIZE)
      .map(item => (item as { textValue: string }).textValue)
      .sort();
    expect(texts).toEqual(expected);
  });

  it('offers more only while the last page came full, since the answer has no total', () => {
    answer(page(COMMENTS_PAGE_SIZE));
    service.load(COHORT);
    expect(service.hasMore()).toBe(true);

    answer(page(3, COMMENTS_PAGE_SIZE));
    service.loadMore();
    expect(service.hasMore()).toBe(false);
  });

  it('asks for the next page and adds it to the comments already there', () => {
    answer(page(COMMENTS_PAGE_SIZE), page(3, COMMENTS_PAGE_SIZE));

    service.load(COHORT);
    service.loadMore();

    expect(paramsOf(1)).toEqual({ page: 1, size: COMMENTS_PAGE_SIZE });
    expect(service.comments()).toHaveLength(COMMENTS_PAGE_SIZE + 3);
  });

  it('starts over when another cohort is loaded', () => {
    answer(page(COMMENTS_PAGE_SIZE), page(1));

    service.load(COHORT);
    service.load('9a1d4e2f-7b6c-4a8d-8e5f-2b3c4d5e6f7a');

    expect(service.comments()).toHaveLength(1);
    expect(paramsOf(1)).toEqual({ page: 0, size: COMMENTS_PAGE_SIZE });
  });

  it('asks for nothing when the id cannot be a cohort id, and shows no comments', () => {
    service.load('c-101');

    expect(get).not.toHaveBeenCalled();
    expect(service.comments()).toEqual([]);
    expect(service.hasMore()).toBe(false);
  });

  it('says it failed and keeps the comments already shown, and a retry asks for the same page again', () => {
    answer(page(COMMENTS_PAGE_SIZE));
    service.load(COHORT);
    get.mockReturnValueOnce(throwError(() => new Error('boom')));

    service.loadMore();

    expect(service.hasError()).toBe(true);
    expect(service.comments()).toHaveLength(COMMENTS_PAGE_SIZE);

    answer(page(2, COMMENTS_PAGE_SIZE));
    service.retry();

    expect(paramsOf(2)).toEqual({ page: 1, size: COMMENTS_PAGE_SIZE });
    expect(service.hasError()).toBe(false);
    expect(service.comments()).toHaveLength(COMMENTS_PAGE_SIZE + 2);
  });

  it('is loading while the answer is on its way, and has loaded once it came', () => {
    const pending = new Observable<unknown[]>(() => undefined);
    get.mockReturnValueOnce(pending);

    service.load(COHORT);

    expect(service.isLoading()).toBe(true);
    expect(service.hasLoaded()).toBe(false);

    answer(page(1));
    service.load(COHORT);

    expect(service.isLoading()).toBe(false);
    expect(service.hasLoaded()).toBe(true);
  });
});
