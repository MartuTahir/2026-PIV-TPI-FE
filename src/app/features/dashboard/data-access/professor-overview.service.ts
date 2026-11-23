import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { Observable, catchError, forkJoin, from, map, mergeMap, of, timeout, toArray } from 'rxjs';

import { HttpGenericService, skipErrorToast } from '../../../core/http';
import { PermissionsService } from '../../../core/services/permissions.service';
import { ApiResponse } from '../../../core/models/api-response.model';
import { APPEALS_PATH } from '../../challenges/theoretical-challenges/data-access/appeal-queue.service';
import type { PendingAppeal } from '../../challenges/theoretical-challenges/data-access/appeal.models';
import { PENDING_BY_CONTENT_PATH } from '../../challenges/theoretical-challenges/data-access/manual-correction.service';
import type { PendingByContent } from '../../challenges/theoretical-challenges/data-access/manual-correction.models';
import type { CohortSummary } from '../../courses/data-access/cohort-dashboard.models';
import {
  cohortProgressEndpoint,
  cohortSummaryEndpoint,
} from '../../courses/data-access/cohort-dashboard.service';
import type { RoadmapCohortProgressWire } from '../../courses/data-access/cohort-progress.models';
import type { CourseCohortItem } from '../../courses/data-access/course-cohort.models';
import {
  type PracticalIntegritySummary,
  type TheorySubmissionsSummary,
  practicalIntegritySummaryPath,
  theorySubmissionsSummaryPath,
} from '../../courses/data-access/submissions-summary.models';
import { cohortDisplayName } from '../../courses/data-access/cohort-settings.models';
import { ProfessorCourseOverview } from './professor-overview.models';

/** A read slower than this shows as "no data": it cannot hold the to-do list back. */
const READ_TIMEOUT_MS = 10000;
/**
 * Courses read at the same time. Each one is four or five requests and the browser opens only a few
 * connections per host: reading all eight at once queued the last ones past the timeout, and the
 * table came back empty.
 */
const COURSES_AT_ONCE = 2;

/**
 * The content whose answers the professor should grade first: the one with the closest deadline
 * among those with answers pending. Without any deadline, the first one of the list.
 *
 * @param items the pending answers of each content, in the order the service sends them
 * @returns the content id, or `null` when nothing waits
 */
export function mostUrgentContentId(items: readonly PendingByContent[] | null): string | null {
  const open = (items ?? []).filter(item => item.pending > 0);
  const due = (item: PendingByContent): string | null => item.nextTeacherDueAt ?? item.nextDueAt;
  const dated = open
    .filter(item => !!due(item))
    .sort((a, b) => (due(a) ?? '').localeCompare(due(b) ?? ''));
  return (dated[0] ?? open[0])?.contentId ?? null;
}

/** Challenges of the submissions summary read at once, as the Entregas page does. */
const SUMMARY_PAGE_SIZE = 100;

/**
 * Challenges with answers waiting for the professor. A challenge can hold several contents, so the
 * contents are grouped by their challenge; one the service sends without it counts on its own.
 *
 * @param items the pending answers of each content
 * @returns how many challenges wait, or `null` when the list could not be read
 */
export function challengesToGrade(items: readonly PendingByContent[] | null): number | null {
  if (!items) return null;
  return new Set(
    items.filter(item => item.pending > 0).map(item => item.challengeId ?? item.contentId),
  ).size;
}

/**
 * Challenges with open appeals, the count the "Ver desafíos con apelaciones" button of Entregas
 * shows: each row of the summary is one challenge, or one quiz linked to none.
 *
 * @param summary the theoretical submissions summary of the course
 * @returns how many challenges have appeals, or `null` when the summary could not be read
 */
export function challengesWithAppeals(summary: TheorySubmissionsSummary | null): number | null {
  if (!summary) return null;
  return summary.challenges.content.filter(row => row.openAppeals > 0).length;
}

/**
 * Challenges with integrity alerts in either backend, the count the "Ver desafíos con alertas"
 * button of Entregas shows: a challenge with alerts in both counts once.
 *
 * @param theory the theoretical summary; its alerts are null without the permission to read them
 * @param practical the practical integrity summary, or null when it was not or could not be read
 * @returns how many challenges have alerts, or `null` when neither backend could tell
 */
export function challengesWithAlerts(
  theory: TheorySubmissionsSummary | null,
  practical: PracticalIntegritySummary | null,
): number | null {
  const theoryKnown = !!theory && theory.totals.openAlerts !== null;
  if (!theoryKnown && !practical) return null;
  const ids = new Set<string>();
  (theoryKnown ? theory.challenges.content : []).forEach((row, index) => {
    // A quiz linked to no challenge is a challenge of its own.
    if ((row.openAlerts ?? 0) > 0) ids.add(row.challengeId ?? `unlinked-${index}`);
  });
  for (const row of practical?.challenges ?? []) {
    if (row.attemptsWithSimilarityAlert > 0) ids.add(row.challengeId);
  }
  return ids.size;
}

/**
 * Reads what the professor home shows of each course.
 *
 * There is no endpoint for every course together, so each course costs four reads, five when the
 * account may see the practical evidence (its alerts).
 * ponytail: one fan-out per course, replace it with a backend summary when there is one.
 */
@Injectable({ providedIn: 'root' })
export class ProfessorOverviewService {
  private readonly http = inject(HttpGenericService);
  private readonly permissions = inject(PermissionsService);

  /** Overview of the given courses. A read that fails leaves only its own values as `null`. */
  overview(
    cohorts: () => readonly CourseCohortItem[],
  ): ResourceRef<ProfessorCourseOverview[] | undefined> {
    return rxResource({
      params: () => {
        const list = cohorts();
        return list.length > 0 ? { list } : undefined;
      },
      stream: ({ params }) =>
        from(params.list).pipe(
          mergeMap(cohort => this.course(cohort), COURSES_AT_ONCE),
          toArray(),
          // Back in the order of the list, which is the order the home shows.
          map(read => params.list.map(cohort => read.find(course => course.id === cohort.id)!)),
        ),
    });
  }

  private course(cohort: CourseCohortItem): Observable<ProfessorCourseOverview> {
    const id = cohort.id;
    const params = { cohortId: id };
    return forkJoin({
      summary: this.read<CohortSummary>(cohortSummaryEndpoint(id)),
      progress: this.read<ApiResponse<RoadmapCohortProgressWire>>(cohortProgressEndpoint(id)),
      answers: this.read<PendingByContent[]>(PENDING_BY_CONTENT_PATH, params),
      // The appeals themselves, for the oldest one and the widget of the home.
      appeals: this.read<PendingAppeal[]>(APPEALS_PATH, params),
      // Grouped by challenge, as Entregas counts them, instead of one per appeal.
      submissions: this.read<TheorySubmissionsSummary>(theorySubmissionsSummaryPath(id), {
        page: '0',
        size: String(SUMMARY_PAGE_SIZE),
      }),
      // Only an account that may see the practical evidence asks for its alerts.
      practical: this.permissions.can('viewAttemptEvidence')
        ? this.read<PracticalIntegritySummary>(practicalIntegritySummaryPath(id), {
            limit: String(SUMMARY_PAGE_SIZE),
          })
        : of(null),
    }).pipe(
      map(({ summary, progress, answers, appeals, submissions, practical }) => {
        const wire = progress?.data ?? null;
        const dues = (answers ?? [])
          .map(item => item.nextTeacherDueAt ?? item.nextDueAt)
          .filter((due): due is string => !!due)
          .sort();
        return {
          id,
          name: cohortDisplayName(cohort),
          active: wire?.activeLast7Days ?? wire?.activeLast_7Days ?? null,
          enrolled: wire?.totalEnrolled ?? null,
          // The home counts challenges with something to grade, not answers nor contents.
          pendingChallenges: challengesToGrade(answers),
          answersContentId: mostUrgentContentId(answers),
          nextDueAt: dues[0] ?? null,
          appeals: challengesWithAppeals(submissions),
          alerts: challengesWithAlerts(submissions, practical),
          requests: summary ? (summary.enrollments.byStatus.PENDING ?? 0) : null,
          pendingByContent: answers,
          pendingAppeals: appeals,
        };
      }),
    );
  }

  /** Quiet read: the home shows "Sin datos" in the value that failed, never a toast. */
  private read<T>(url: string, params?: Record<string, string>): Observable<T | null> {
    return this.http.get<T>(url, { ...(params ? { params } : {}), context: skipErrorToast() }).pipe(
      timeout(READ_TIMEOUT_MS),
      catchError(() => of(null)),
    );
  }
}
