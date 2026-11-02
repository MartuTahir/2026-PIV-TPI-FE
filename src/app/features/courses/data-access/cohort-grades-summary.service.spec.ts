import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CohortGradesService } from './cohort-grades.service';
import {
  CourseGradeMatrix,
  GradebookColumn,
  GradebookContext,
  GradebookSnapshot,
} from './cohort-grades.models';
import { CohortGradesSummaryService } from './cohort-grades-summary.service';

const settle = async (): Promise<void> => {
  await new Promise(resolve => setTimeout(resolve));
  TestBed.tick();
};

const column: GradebookColumn = {
  challengeId: 'c1',
  title: 'Quiz 1',
  sectionId: 's1',
  sectionName: 'Unit 1',
  mandatory: true,
  approvalThreshold: null,
};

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

const snapshot: GradebookSnapshot = {
  columns: [column],
  students: [
    { userId: 'ana', fullName: 'Ana', studentNumber: null, groupIds: [] },
    { userId: 'bruno', fullName: 'Bruno', studentNumber: null, groupIds: [] },
  ],
  matrix,
};

describe('CohortGradesSummaryService', () => {
  let service: CohortGradesSummaryService;
  let loadGradebook: ReturnType<
    typeof vi.fn<(context: GradebookContext) => Observable<GradebookSnapshot>>
  >;

  beforeEach(() => {
    loadGradebook = vi.fn((_context: GradebookContext) => of(snapshot));
    TestBed.configureTestingModule({
      providers: [{ provide: CohortGradesService, useValue: { loadGradebook } }],
    });
    service = TestBed.inject(CohortGradesSummaryService);
  });

  it('summaryResource_noCohortYet_readsNothing', async () => {
    const cohortId = signal<string | undefined>(undefined);

    const resource = TestBed.runInInjectionContext(() => service.summaryResource(cohortId));
    await settle();

    expect(loadGradebook).not.toHaveBeenCalled();
    expect(resource.value()).toBeUndefined();
  });

  it('summaryResource_cohortKnown_readsTheGradebookOfThatCohort', async () => {
    const cohortId = signal<string | undefined>('cohort-1');

    TestBed.runInInjectionContext(() => service.summaryResource(cohortId));
    await settle();

    expect(loadGradebook).toHaveBeenCalledWith({ cohortId: 'cohort-1' });
  });

  it('summaryResource_answer_isTheE1ShapedSummaryOfTheCohort', async () => {
    const cohortId = signal<string | undefined>('cohort-1');

    const resource = TestBed.runInInjectionContext(() => service.summaryResource(cohortId));
    await settle();

    const summary = resource.value()?.summary;
    expect(summary?.courseId).toBe('cohort-1');
    expect(summary?.source).toBe('local');
    expect(summary?.students).toMatchObject({ total: 2, approved: 1, notStarted: 1 });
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

  it('summaryResource_readFails_reportsTheError', async () => {
    loadGradebook.mockReturnValue(throwError(() => new Error('boom')));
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

    expect(loadGradebook).toHaveBeenLastCalledWith({ cohortId: 'cohort-2' });
    expect(resource.value()?.summary.courseId).toBe('cohort-2');
  });
});
