import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import {
  CohortSurveyCommentsState,
  createCohortSurveyComments,
} from './cohort-survey-comments.state';

const commentsUrl = (cohortId: string): string =>
  `/api/course/course-cohorts/${cohortId}/survey/analytics/comments`;

const fullPage = (prefix: string): Record<string, unknown>[] =>
  Array.from({ length: 20 }, (_, index) => ({
    answer_id: `${prefix}-${index}`,
    question_text: 'Q',
    text_value: `${prefix} ${index + 1}`,
  }));

describe('createCohortSurveyComments', () => {
  let http: HttpTestingController;
  let cohortId: WritableSignal<string | undefined>;
  let comments: CohortSurveyCommentsState;

  const settle = async (): Promise<void> => {
    await new Promise(resolve => setTimeout(resolve));
    TestBed.tick();
  };

  const read = (id: string): TestRequest => http.expectOne(req => req.url === commentsUrl(id));

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    cohortId = signal<string | undefined>('cohort-1');
    comments = TestBed.runInInjectionContext(() => createCohortSurveyComments(cohortId));
    TestBed.tick();
  });

  afterEach(() => http.verify());

  /** Answers a full first page and asks the second one. */
  async function secondPageAsked(): Promise<TestRequest> {
    read('cohort-1').flush(fullPage('first'));
    await settle();
    expect(comments.hasMore()).toBe(true);
    comments.loadMore();
    TestBed.tick();
    expect(comments.loadingMore()).toBe(true);
    const second = read('cohort-1');
    expect(second.request.params.get('page')).toBe('1');
    return second;
  }

  it('state_exactlyTwentyThenAnEmptyPage_endsWithTwoPagesAndNoMore', async () => {
    // GIVEN
    const second = await secondPageAsked();

    // WHEN
    second.flush([]);
    await settle();

    // THEN
    expect(comments.state()).toBe('ready');
    expect(comments.pages().map(page => page.length)).toEqual([20, 0]);
    expect(comments.hasMore()).toBe(false);
    expect(comments.loadingMore()).toBe(false);
    expect(comments.moreFailed()).toBe(false);

    // WHEN: asked again with nothing more to read
    comments.loadMore();
    TestBed.tick();

    // THEN
    http.expectNone(req => req.url === commentsUrl('cohort-1'));
  });

  it('state_notFoundOnALaterPage_isAFailedNextPageThatKeepsTheFirst', async () => {
    // GIVEN
    const second = await secondPageAsked();

    // WHEN: the survey is gone by the time the next page is asked
    second.flush({ title: 'Not Found' }, { status: 404, statusText: 'Not Found' });
    await settle();

    // THEN: not taken as "no survey yet", the twenty comments stay
    expect(comments.state()).toBe('ready');
    expect(comments.moreFailed()).toBe(true);
    expect(comments.forbidden()).toBe(false);
    expect(comments.pages().map(page => page.length)).toEqual([20]);

    // WHEN: retried
    comments.reload();
    TestBed.tick();

    // THEN: the same page is asked again
    const retried = read('cohort-1');
    expect(retried.request.params.get('page')).toBe('1');
    retried.flush([]);
    await settle();
    expect(comments.pages().map(page => page.length)).toEqual([20, 0]);
  });

  it('state_notFoundOnTheFirstPage_isAReadyBlockWithNoComments', async () => {
    // GIVEN / WHEN
    read('cohort-1').flush({ title: 'Not Found' }, { status: 404, statusText: 'Not Found' });
    await settle();

    // THEN
    expect(comments.state()).toBe('ready');
    expect(comments.pages()).toEqual([]);
    expect(comments.hasMore()).toBe(false);
  });

  it('state_cohortGone_dropsEveryPage', async () => {
    // GIVEN
    read('cohort-1').flush(fullPage('first'));
    await settle();

    // WHEN: the permission is lost, so there is no cohort to read
    cohortId.set(undefined);
    TestBed.tick();

    // THEN
    expect(comments.state()).toBe('loading');
    expect(comments.pages()).toEqual([]);
    http.expectNone(() => true);
  });
});
