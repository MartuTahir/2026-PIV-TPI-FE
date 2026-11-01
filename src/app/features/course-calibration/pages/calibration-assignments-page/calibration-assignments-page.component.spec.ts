import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { expect } from 'vitest';

import { provideFakeI18n, spanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  FakeResource,
  fakeResource,
} from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { ChallengeAssignment, Page, PendingEvaluation } from '../../data-access/calibration.models';
import { CourseEvaluationStatusService } from '../../data-access/course-calibration-api';
import { CalibrationAssignmentsPageComponent } from './calibration-assignments-page.component';

const minutesAgo = (minutes: number): string =>
  new Date(Date.now() - minutes * 60_000).toISOString();

describe('CalibrationAssignmentsPageComponent', () => {
  let fixture: ComponentFixture<CalibrationAssignmentsPageComponent>;
  let page: CalibrationAssignmentsPageComponent;
  let assignments: FakeResource<Page<ChallengeAssignment> | undefined>;
  let pending: FakeResource<Page<PendingEvaluation> | undefined>;

  function render(
    assigned: ChallengeAssignment[] | undefined,
    waiting: PendingEvaluation[] | undefined,
  ): HTMLElement {
    assignments = fakeResource<Page<ChallengeAssignment> | undefined>(
      assigned && { items: assigned },
    );
    pending = fakeResource<Page<PendingEvaluation> | undefined>(waiting && { items: waiting });
    TestBed.configureTestingModule({
      imports: [CalibrationAssignmentsPageComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        {
          provide: CourseEvaluationStatusService,
          useValue: {
            assignmentsResource: (): FakeResource<Page<ChallengeAssignment> | undefined> =>
              assignments,
            pendingResource: (): FakeResource<Page<PendingEvaluation> | undefined> => pending,
          },
        },
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'c1' }) } },
      ],
    });
    fixture = TestBed.createComponent(CalibrationAssignmentsPageComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('lists the run of each challenge with a link to it and counts the fixed ones', () => {
    render(
      [
        {
          challenge_id: 'challenge-1111',
          calibration_run_id: 'run-aaaa',
          locked_at: minutesAgo(10),
        },
        { challenge_id: 'challenge-2222', calibration_run_id: 'run-bbbb' },
      ],
      [],
    );

    expect(page.assignmentRows()).toHaveLength(2);
    expect(page.lockedCount()).toBe(1);
    expect(page.runLink(page.assignmentRows()[0])).toBe(
      '/courses/c1/ai-consumption/calibration/runs/run-aaaa',
    );
  });

  it('names each challenge by its place and each run by a link, never by a piece of an id', () => {
    const element = render(
      [
        { challenge_id: 'challenge-1111', calibration_run_id: 'run-aaaa' },
        { challenge_id: 'challenge-2222', calibration_run_id: 'run-bbbb' },
      ],
      [],
    );

    // The column header says "Desafío": the cell only holds the place, like "Caso" and "Intento".
    expect(page.assignmentRows().map(row => row['challenge'])).toEqual([1, 2]);
    expect(page.assignmentRows()[0]['run']).toBe('courses.calibration.assignments.openRun');
    expect(element.textContent).not.toContain('challenge-1111');
    expect(element.textContent).not.toContain('challenge-2222');
    expect(element.textContent).not.toContain('run-aaaa');
    const links = Array.from(element.querySelectorAll<HTMLAnchorElement>('a.detail-link'));
    expect(links).toHaveLength(2);
    expect(links[0].getAttribute('aria-label')).toBe('courses.calibration.assignments.openRunFor');
    expect(links[0].getAttribute('aria-label')).not.toContain('run-aaaa');
  });

  it('words the link of a run so it reads with a number now and with a title later', () => {
    const i18n = spanishI18n();

    expect(i18n.t('courses.calibration.assignments.challengeNumber', { n: 2 })).toBe('Desafío 2');
    expect(i18n.t('courses.calibration.assignments.openRunFor', { challenge: 'Desafío 2' })).toBe(
      'Ver la corrida: Desafío 2',
    );
    expect(i18n.t('courses.calibration.assignments.openRunFor', { challenge: 'Variables' })).toBe(
      'Ver la corrida: Variables',
    );
  });

  it('lists the attempts waiting for a calibration with how long they wait', () => {
    const element = render(
      [],
      [
        { id: 'p1', attempt_id: 'attempt-1', state: 'WAITING', queued_at: minutesAgo(125) },
        { id: 'p2', attempt_id: 'attempt-2', state: 'WAITING', queued_at: minutesAgo(3) },
      ],
    );

    expect(page.pendingRows()[0]['wait']).toBe('courses.calibration.pending.wait.hours');
    expect(page.pendingRows()[1]['reason']).toBe('—');
    // An attempt is named by its place, never by a piece of its id.
    expect(page.pendingRows().map(row => row['attempt'])).toEqual([1, 2]);
    expect(JSON.stringify(page.pendingRows())).not.toContain('attempt-');
    expect(page.longestWaitMs()).toBeGreaterThan(120 * 60_000);
    expect(element.textContent).toContain('courses.calibration.assignments.emptyTitle');
  });

  it('words a wait in days, hours, minutes or less than a minute', () => {
    render([], []);

    expect(page.waitText(3 * 24 * 3_600_000)).toBe('courses.calibration.pending.wait.days');
    expect(page.waitText(5 * 60_000)).toBe('courses.calibration.pending.wait.minutes');
    expect(page.waitText(10_000)).toBe('courses.calibration.pending.wait.lessThanMinute');
    expect(page.waitText(Number.NaN)).toBe('courses.calibration.pending.wait.lessThanMinute');
  });

  it('shows each list failure on its own and reloads both', () => {
    const element = render(undefined, undefined);
    assignments.error.set(new HttpErrorResponse({ status: 403 }));
    pending.error.set(new HttpErrorResponse({ status: 503 }));
    fixture.detectChanges();

    expect(element.textContent).toContain('courses.calibration.assignments.loadError');
    expect(element.textContent).toContain('courses.calibration.pending.loadError');
    page.reload();
    expect(assignments.reload).toHaveBeenCalled();
    expect(pending.reload).toHaveBeenCalled();
  });
});
