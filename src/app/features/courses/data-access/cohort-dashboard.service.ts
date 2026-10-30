import { HttpContext, HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { ApiResponse } from '../../../core/models/api-response.model';
import { CohortCommunityStats, parseCohortCommunityStats } from './cohort-community-stats.models';
import { CohortRiskSummary, CohortSummary, CohortSurveyKpi } from './cohort-dashboard.models';
import {
  RoadmapCohortProgress,
  RoadmapCohortProgressWire,
  RoadmapXpTimeline,
} from './cohort-progress.models';
import { XpWeekRange } from './cohort-xp-weeks';

/**
 * Path of the counters of one cohort in Courses, relative to `environment.apiUrl`.
 *
 * @param cohortId cohort whose counters are read; it is the id of the URL, not `courseBaseId`.
 * @returns the path of the summary.
 */
export const cohortSummaryEndpoint = (cohortId: string): string =>
  `/course/course-cohorts/${encodeURIComponent(cohortId)}/summary`;

/**
 * Path of the progress summary of one cohort in Roadmap. Roadmap calls the cohort `courseId`, so
 * the id sent is the one of the cohort too, never the roadmap id.
 *
 * @param cohortId cohort whose progress is read.
 * @returns the path of the summary.
 */
export const cohortProgressEndpoint = (cohortId: string): string =>
  `/roadmap/courses/${encodeURIComponent(cohortId)}/progress/summary`;

/**
 * Path of the weekly XP of one cohort in Roadmap.
 *
 * @param cohortId cohort whose XP is read.
 * @returns the path of the series.
 */
export const cohortXpTimelineEndpoint = (cohortId: string): string =>
  `/roadmap/courses/${encodeURIComponent(cohortId)}/xp-timeline`;

/**
 * Path of the community numbers of one cohort, relative to `environment.apiUrl` (the Gateway
 * routes `/api/community` to Community, the same prefix as `CommunityService`).
 *
 * @param cohortId cohort whose community is read.
 * @returns the path of the stats.
 */
export const cohortCommunityStatsEndpoint = (cohortId: string): string =>
  `/community/cohorts/${encodeURIComponent(cohortId)}/stats`;

/**
 * Path of the teacher panel (risk and approval) of one cohort in Backoffice.
 *
 * @param cohortId cohort whose risk is read.
 * @returns the path of the teacher panel.
 */
export const cohortRiskEndpoint = (cohortId: string): string =>
  `/backoffice/reports/courses/${encodeURIComponent(cohortId)}/teacher`;

/**
 * Path of the CSAT/NPS survey KPIs of one cohort in Backoffice.
 *
 * @param cohortId cohort whose survey KPIs are read.
 * @returns the path of the KPIs.
 */
export const cohortSurveyKpiEndpoint = (cohortId: string): string =>
  `/backoffice/reports/courses/${encodeURIComponent(cohortId)}/kpis`;

/**
 * A read whose failure the block of the tab explains by itself, so the global error toast stays
 * quiet (the same criterion as `StudentProgressService`).
 */
function quietRead(url: string, params?: Record<string, string>): HttpResourceRequest {
  return {
    url,
    ...(params ? { params } : {}),
    context: new HttpContext().set(SKIP_ERROR_TOAST, true),
  };
}

/** Roadmap wraps its answers in `ApiResponse<T>`; Courses answers the DTO itself. */
function unwrap<T>(raw: unknown): T {
  return (raw as ApiResponse<T>).data;
}

/**
 * Takes the envelope off the progress summary and settles the key of the active students, which
 * arrives as `activeLast_7Days` today and would arrive as `activeLast7Days` if the case converter
 * learned about digits. A key that is missing stays `null`, never 0.
 */
function parseProgress(raw: unknown): RoadmapCohortProgress {
  const { activeLast_7Days, activeLast7Days, ...rest } = unwrap<RoadmapCohortProgressWire>(raw);
  return { ...rest, activeLast7Days: activeLast7Days ?? activeLast_7Days ?? null };
}

/**
 * Reads the counters of a cohort for its summary tab. Every block of the tab owns its request, so
 * one failure leaves the others usable, and each block explains its own failure.
 *
 * Queries are `httpResource`s that send nothing while the cohort id is `undefined`. They must be
 * created in an injection context.
 */
@Injectable({ providedIn: 'root' })
export class CohortDashboardService {
  private readonly http = inject(HttpGenericService);

  /**
   * Enrollments, invitations, groups, team and attendance totals of one cohort (Courses). Courses
   * answers ADMIN, GESTOR and the PROFESSOR with a write assignment; anyone else gets a 403.
   *
   * @param cohortId id of the cohort, or `undefined` while it is not ready to be read.
   */
  summaryResource(cohortId: () => string | undefined): HttpResourceRef<CohortSummary | undefined> {
    return this.http.resource<CohortSummary>(() => {
      const id = cohortId();
      return id ? quietRead(cohortSummaryEndpoint(id)) : undefined;
    });
  }

  /**
   * Progress, XP and activity of one cohort (Roadmap). Roadmap answers ADMIN, GESTOR and the
   * PROFESSOR who owns the cohort; anyone else gets a 403, and a 503 when Courses cannot confirm
   * the ownership.
   *
   * @param cohortId id of the cohort, or `undefined` while it is not ready to be read.
   */
  progressResource(
    cohortId: () => string | undefined,
  ): HttpResourceRef<RoadmapCohortProgress | undefined> {
    return this.http.resource<RoadmapCohortProgress>(
      () => {
        const id = cohortId();
        return id ? quietRead(cohortProgressEndpoint(id)) : undefined;
      },
      { parse: parseProgress },
    );
  }

  /**
   * XP generated per ISO week by the cohort (Roadmap). The range is sent in full: Roadmap's own
   * default goes back twelve weeks from today, which touches thirteen ISO weeks.
   *
   * @param cohortId id of the cohort, or `undefined` while it is not ready to be read.
   * @param range first and last day to ask, both inclusive.
   */
  xpTimelineResource(
    cohortId: () => string | undefined,
    range: () => XpWeekRange,
  ): HttpResourceRef<RoadmapXpTimeline | undefined> {
    return this.http.resource<RoadmapXpTimeline>(
      () => {
        const id = cohortId();
        if (!id) {
          return undefined;
        }
        const { from, to } = range();
        return quietRead(cohortXpTimelineEndpoint(id), { granularity: 'week', from, to });
      },
      { parse: unwrap<RoadmapXpTimeline> },
    );
  }

  /**
   * Posts, unanswered questions, validated answers, open reports, active participants and the
   * median time to a first answer of one cohort (Community). Community answers ADMIN, GESTOR and
   * the PROFESSOR or PROFESSOR_READ_ONLY of the cohort; anyone else gets a 403. It answers 404
   * while the community of the cohort is not provisioned (the cohort was not activated yet).
   *
   * @param cohortId id of the cohort, or `undefined` while it is not ready to be read.
   */
  communityStatsResource(
    cohortId: () => string | undefined,
  ): HttpResourceRef<CohortCommunityStats | undefined> {
    return this.http.resource<CohortCommunityStats>(
      () => {
        const id = cohortId();
        return id ? quietRead(cohortCommunityStatsEndpoint(id)) : undefined;
      },
      { parse: parseCohortCommunityStats },
    );
  }

  /**
   * Risk levels, approval rate and student risk metrics of one cohort (Backoffice).
   *
   * @param cohortId id of the cohort, or `undefined` while it is not ready to be read.
   */
  riskResource(cohortId: () => string | undefined): HttpResourceRef<CohortRiskSummary | undefined> {
    return this.http.resource<CohortRiskSummary>(() => {
      const id = cohortId();
      return id ? quietRead(cohortRiskEndpoint(id)) : undefined;
    });
  }

  /**
   * CSAT / NPS satisfaction metrics and rating distribution of one cohort (Backoffice).
   *
   * @param cohortId id of the cohort, or `undefined` while it is not ready to be read.
   */
  surveyKpiResource(
    cohortId: () => string | undefined,
  ): HttpResourceRef<CohortSurveyKpi | undefined> {
    return this.http.resource<CohortSurveyKpi>(() => {
      const id = cohortId();
      return id ? quietRead(cohortSurveyKpiEndpoint(id)) : undefined;
    });
  }
}
