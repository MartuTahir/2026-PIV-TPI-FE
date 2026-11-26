import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService, READ_ONLY_REQUEST } from '../../../core/http';
import { HEATMAP_PAGE_SIZE } from './cohort-grades-summary.view';
import { CohortGradesService } from './cohort-grades.service';
import {
  CourseGradeMatrix,
  GradebookColumn,
  GradebookPage,
  GradebookPageQuery,
} from './cohort-grades.models';
import { EngineGradesSummaryDto } from './cohort-grades-summary.models';
import { CohortGradesSummaryService } from './cohort-grades-summary.service';

const settle = async (): Promise<void> => {
  await new Promise(resolve => setTimeout(resolve));
  TestBed.tick();
};

const column = (challengeId: string, mandatory = true): GradebookColumn => ({
  challengeId,
  title: 'Quiz ' + challengeId,
  sectionId: 's1',
  sectionName: 'Unit 1',
  mandatory,
  approvalThreshold: null,
});

const matrix: CourseGradeMatrix = {
  courseId: 'cohort-1',
  calculatedAt: '2026-10-31T10:00:00',
  rule: 'AVERAGE_MANDATORY',
  approvalThreshold: 60,
  challenges: [],
  rows: [
    {
      studentId: 'ana',
      finalScore: 80,
      status: 'APPROVED',
      cells: [
        {
          challengeId: 'c1',
          countedScore: 80,
          countedAttemptId: 'a1',
          verdict: 'PASSED',
          status: 'COMPLETED',
          attemptsUsed: 1,
          pendingCorrection: false,
        },
      ],
    },
  ],
};

const firstPage: GradebookPage = {
  columns: [column('c1')],
  students: [
    { userId: 'ana', fullName: 'Ana', studentNumber: null, groupIds: [] },
    { userId: 'bruno', fullName: 'Bruno', studentNumber: null, groupIds: [] },
  ],
  matrix,
  pagination: { page: 0, size: HEATMAP_PAGE_SIZE, totalElements: 30, totalPages: 3 },
};

const dto = (over: Partial<EngineGradesSummaryDto> = {}): EngineGradesSummaryDto => ({
  courseId: 'cohort-1',
  generatedAt: '2026-10-31T10:00:00Z',
  status: 'AVAILABLE',
  rule: 'AVERAGE_MANDATORY',
  approvalThreshold: 60,
  students: {
    total: 30,
    approved: 10,
    failed: 5,
    inProgress: 5,
    notStarted: 10,
    pendingCorrectionAttempts: 4,
  },
  finalScore: {
    average: 71.5,
    median: 72,
    distribution: { '0-19': 1, '20-39': 2, '40-59': 3, '60-79': 4, '80-100': 5 },
  },
  challenges: [
    {
      challengeId: 'c1',
      title: 'Quiz c1',
      mandatory: true,
      approvalRatePct: 99,
      averageAttempts: 1.5,
      avgResolutionSeconds: 90,
      lateSubmissions: 2,
      pendingCorrection: 4,
      annulledAttempts: 1,
      passed: 6,
      failed: 2,
      submitted: 12,
    },
  ],
  ...over,
});

describe('CohortGradesSummaryService', () => {
  let service: CohortGradesSummaryService;
  let loadGradebookPage: ReturnType<
    typeof vi.fn<(query: GradebookPageQuery) => Observable<GradebookPage>>
  >;
  const pagedRoadmapColumns = vi.fn();
  const rosterPage = vi.fn();
  const get = vi.fn();
  const post = vi.fn();

  type PostCall = [
    string,
    Record<string, unknown>,
    { params: Record<string, unknown>; context: HttpContext },
  ];
  const postCall = (index = 0): PostCall => post.mock.calls[index] as PostCall;
  const statusError = (status: number): HttpErrorResponse =>
    new HttpErrorResponse({ status, url: '/api/engine-challenge/courses/cohort-1/grades/summary' });

  beforeEach(() => {
    loadGradebookPage = vi.fn((_query: GradebookPageQuery) => of(firstPage));
    pagedRoadmapColumns.mockReset().mockReturnValue(of([column('c1'), column('c2', false)]));
    rosterPage.mockReset().mockReturnValue(of({ totalElements: 30 }));
    get.mockReset().mockReturnValue(of(dto()));
    post.mockReset().mockReturnValue(of(dto()));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CohortGradesService,
          useValue: { loadGradebookPage, pagedRoadmapColumns, rosterPage },
        },
        { provide: HttpGenericService, useValue: { get, post } },
      ],
    });
    service = TestBed.inject(CohortGradesSummaryService);
  });

  it('summaryResource_noCohortYet_readsNothing', async () => {
    const cohortId = signal<string | undefined>(undefined);

    const resource = TestBed.runInInjectionContext(() => service.summaryResource(cohortId));
    await settle();

    expect(post).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
    expect(loadGradebookPage).not.toHaveBeenCalled();
    expect(resource.value()).toBeUndefined();
  });

  it('summaryReadsTheEngineAggregateWithTheScopeInTheBodyAndEnrolledCountInTheUrl', async () => {
    const cohortId = signal<string | undefined>('cohort-1');

    TestBed.runInInjectionContext(() => service.summaryResource(cohortId));
    await settle();

    // The enrolled students are one participants read of a single row: only its total matters.
    expect(rosterPage).toHaveBeenCalledWith({ cohortId: 'cohort-1', page: 0, size: 1 });
    const [url, body, options] = postCall();
    expect(url).toBe('/engine-challenge/courses/cohort-1/grades/summary');
    expect(body).toEqual({ challengeIds: ['c1', 'c2'], mandatoryChallengeIds: ['c1'] });
    expect(options.params).toEqual({ enrolled_count: 30 });
    expect(get).not.toHaveBeenCalled();
  });

  it('submissions_courseWithoutMandatoryChallenges_sendsNoMandatoryList', async () => {
    pagedRoadmapColumns.mockReturnValue(of([column('c1', false)]));
    const cohortId = signal<string | undefined>('cohort-1');

    TestBed.runInInjectionContext(() => service.submissionsResource(cohortId));
    await settle();

    expect(Object.keys(postCall()[1])).toEqual(['challengeIds']);
  });

  it('submissions_courseWithManyChallenges_keepsEveryIdOutOfTheUrl', async () => {
    // 164 challenges, as Programacion V: in the query string they built a URL the Gateway refused.
    const many = Array.from({ length: 164 }, (_, index) =>
      column(`00000000-0000-4000-8000-${String(index).padStart(12, '0')}`, index % 2 === 0),
    );
    pagedRoadmapColumns.mockReturnValue(of(many));
    const cohortId = signal<string | undefined>('cohort-1');

    const resource = TestBed.runInInjectionContext(() => service.submissionsResource(cohortId));
    await settle();

    const [url, body, options] = postCall();
    expect(url).toBe('/engine-challenge/courses/cohort-1/grades/summary');
    expect(body['challengeIds']).toHaveLength(164);
    expect(body['mandatoryChallengeIds']).toHaveLength(82);
    expect(options.params).toEqual({ enrolled_count: 30 });
    expect(resource.error()).toBeUndefined();
  });

  it('submissions_engineWithoutThePostForm_readsTheQueryForm', async () => {
    post.mockReturnValue(throwError(() => statusError(405)));
    const cohortId = signal<string | undefined>('cohort-1');

    const resource = TestBed.runInInjectionContext(() => service.submissionsResource(cohortId));
    await settle();

    const [url, options] = get.mock.calls[0] as [string, { params: Record<string, unknown> }];
    expect(url).toBe('/engine-challenge/courses/cohort-1/grades/summary');
    expect(options.params).toEqual({
      challenge_ids: 'c1,c2',
      mandatory_challenge_ids: 'c1',
      enrolled_count: 30,
    });
    expect(resource.value()?.summary.challenges[0]).toMatchObject({ submitted: 12 });
  });

  it('submissions_postFailsForAnotherReason_reportsItWithoutAskingAgain', async () => {
    post.mockReturnValue(throwError(() => statusError(500)));
    const cohortId = signal<string | undefined>('cohort-1');

    const resource = TestBed.runInInjectionContext(() => service.submissionsResource(cohortId));
    await settle();

    expect(get).not.toHaveBeenCalled();
    expect(resource.error()).toBeTruthy();
  });

  it.each([404, 501])('submissions_postAnswers%i_readsTheQueryForm', async status => {
    post.mockReturnValue(throwError(() => statusError(status)));
    const cohortId = signal<string | undefined>('cohort-1');

    const resource = TestBed.runInInjectionContext(() => service.submissionsResource(cohortId));
    await settle();

    expect(get).toHaveBeenCalledTimes(1);
    expect(resource.error()).toBeUndefined();
  });

  it('summary_post_isMarkedAsAReadOnlyRequest', async () => {
    const cohortId = signal<string | undefined>('cohort-1');

    TestBed.runInInjectionContext(() => service.summaryResource(cohortId));
    await settle();

    expect(postCall()[2].context.get(READ_ONLY_REQUEST)).toBe(true);
  });

  it('summaryResource_answer_isTheEngineSummaryOfTheCohort', async () => {
    const cohortId = signal<string | undefined>('cohort-1');

    const resource = TestBed.runInInjectionContext(() => service.summaryResource(cohortId));
    await settle();

    const summary = resource.value()?.summary;
    expect(summary?.courseId).toBe('cohort-1');
    expect(summary?.source).toBe('engine');
    expect(summary?.students).toMatchObject({ total: 30, approved: 10, notStarted: 10 });
    expect(summary?.finalScore.average).toBe(71.5);
  });

  it('approvalRateUsesPassedOverDecided', async () => {
    post.mockReturnValue(
      of(
        dto({
          challenges: [
            { ...dto().challenges[0], challengeId: 'c1', passed: 6, failed: 2 },
            { ...dto().challenges[0], challengeId: 'c2', passed: 0, failed: 0 },
          ],
        }),
      ),
    );
    const cohortId = signal<string | undefined>('cohort-1');

    const resource = TestBed.runInInjectionContext(() => service.summaryResource(cohortId));
    await settle();

    // The rate of the server (99) is ignored: it is computed from the counts shown next to it.
    expect(resource.value()?.summary.challenges.map(c => c.approvalRatePct)).toEqual([75, null]);
  });

  it('heatmapReadsOnlyTheFirstPage', async () => {
    const cohortId = signal<string | undefined>('cohort-1');

    const resource = TestBed.runInInjectionContext(() => service.summaryResource(cohortId));
    await settle();

    expect(loadGradebookPage).toHaveBeenCalledTimes(1);
    expect(loadGradebookPage).toHaveBeenCalledWith({
      cohortId: 'cohort-1',
      page: 0,
      size: HEATMAP_PAGE_SIZE,
    });
    // The roster total is the one of the whole cohort, not of the page that was read.
    expect(resource.value()?.gradebook.total).toBe(30);
  });

  it('summaryResource_answer_carriesTheRosterRowsForTheHeatmap', async () => {
    const cohortId = signal<string | undefined>('cohort-1');

    const resource = TestBed.runInInjectionContext(() => service.summaryResource(cohortId));
    await settle();

    const gradebook = resource.value()?.gradebook;
    expect(gradebook?.columns.map(c => c.challengeId)).toEqual(['c1']);
    expect(gradebook?.rows.map(row => [row.student.userId, row.cells[0].state])).toEqual([
      ['ana', 'passed'],
      ['bruno', 'notStarted'],
    ]);
  });

  it('summaryResource_courseWithoutChallenges_doesNotAskTheEngine', async () => {
    pagedRoadmapColumns.mockReturnValue(of([]));
    const cohortId = signal<string | undefined>('cohort-1');

    const resource = TestBed.runInInjectionContext(() => service.summaryResource(cohortId));
    await settle();

    expect(post).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
    expect(resource.value()?.summary).toMatchObject({
      status: 'NO_DATA',
      students: { total: 30, notStarted: 30 },
    });
  });

  it('submissionsResource_readsTheSummaryAndTheColumnsWithoutTheGradebook', async () => {
    const cohortId = signal<string | undefined>('cohort-1');

    const resource = TestBed.runInInjectionContext(() => service.submissionsResource(cohortId));
    await settle();

    expect(loadGradebookPage).not.toHaveBeenCalled();
    expect(resource.value()?.columns.map(c => c.challengeId)).toEqual(['c1', 'c2']);
    expect(resource.value()?.summary.challenges[0]).toMatchObject({
      submitted: 12,
      passed: 6,
      pendingCorrection: 4,
    });
  });

  it('summaryResource_readFails_reportsTheError', async () => {
    post.mockReturnValue(throwError(() => new Error('boom')));
    const cohortId = signal<string | undefined>('cohort-1');

    const resource = TestBed.runInInjectionContext(() => service.summaryResource(cohortId));
    await settle();

    expect(resource.error()).toBeTruthy();
  });

  it('summaryResource_cohortChanges_readsTheNewOneAndKeepsNoStaleAnswer', async () => {
    const cohortId = signal<string | undefined>('cohort-1');
    const resource = TestBed.runInInjectionContext(() => service.summaryResource(cohortId));
    await settle();

    cohortId.set('cohort-2');
    await settle();

    expect(loadGradebookPage).toHaveBeenLastCalledWith({
      cohortId: 'cohort-2',
      page: 0,
      size: HEATMAP_PAGE_SIZE,
    });
    expect(resource.value()?.summary.courseId).toBe('cohort-2');
  });
});
