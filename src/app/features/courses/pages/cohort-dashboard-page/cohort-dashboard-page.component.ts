import { HttpResourceRef } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, Signal, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';

import { TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { BlockState, blockStateOf } from '../../../../core/utils/block-state';
import { CourseTabHeaderComponent } from '../../../../shared/ui/course-tab-header/course-tab-header.component';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortDashboardService } from '../../data-access/cohort-dashboard.service';
import { COHORT_ID_PARAM } from '../../data-access/cohort-membership.guard';
import type { CourseAiQuery } from '../../data-access/course-ai-consumption.models';
import { CourseAiConsumptionService } from '../../data-access/course-ai-consumption.service';
import { errorStatus } from '../../data-access/http-error.utils';
import { COURSES_HELP_TOPICS } from '../../help-topics';
import { CohortCommunitySummaryComponent } from '../../ui/cohort-community-summary/cohort-community-summary.component';
import { CohortAiSummaryComponent } from '../../ui/cohort-ai-summary/cohort-ai-summary.component';
import { CohortCoursesSummaryComponent } from '../../ui/cohort-courses-summary/cohort-courses-summary.component';
import { CohortDashboardFiltersComponent } from '../../ui/cohort-dashboard-filters/cohort-dashboard-filters.component';
import { CohortProgressSummaryComponent } from '../../ui/cohort-progress-summary/cohort-progress-summary.component';
import { CohortStudentAttendanceComponent } from '../../ui/cohort-student-attendance/cohort-student-attendance.component';
import { CohortRiskSummaryComponent } from '../../ui/cohort-risk-summary/cohort-risk-summary.component';
import { CohortSurveySummaryComponent } from '../../ui/cohort-survey-summary/cohort-survey-summary.component';
import { CohortXpTimelineComponent } from '../../ui/cohort-xp-timeline/cohort-xp-timeline.component';
import { createCohortDashboardFilters } from './cohort-dashboard-filters.state';

/** Status Courses and Roadmap answer to someone who may not read the summary of the cohort. */
const FORBIDDEN = 403;

/** Status Community answers while the community of the cohort is not provisioned yet. */
const NOT_FOUND = 404;

/** What a block of the tab needs from its request to be drawn. */
export interface DashboardBlock<T> {
  state: Signal<BlockState>;
  /** The answer, only once it is the one of this cohort. */
  data: Signal<T | undefined>;
  forbidden: Signal<boolean>;
  reload: () => void;
}

/**
 * Summary tab of a cohort: the counters of the whole cohort, one block per request so a failure in
 * one leaves the others usable. This page decides *when* a request may run and keeps the answer of
 * one cohort from showing on another; the blocks only draw what they are given.
 */
@Component({
  selector: 'app-cohort-dashboard-page',
  imports: [
    CohortCommunitySummaryComponent,
    CohortAiSummaryComponent,
    CohortCoursesSummaryComponent,
    CohortDashboardFiltersComponent,
    CohortProgressSummaryComponent,
    CohortStudentAttendanceComponent,
    CohortRiskSummaryComponent,
    CohortSurveySummaryComponent,
    CohortXpTimelineComponent,
    CourseTabHeaderComponent,
    HelpHintComponent,
    TPipe,
  ],
  templateUrl: './cohort-dashboard-page.component.html',
  styleUrl: './cohort-dashboard-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortDashboardPageComponent {
  protected readonly help = COURSES_HELP_TOPICS;
  private readonly route = inject(ActivatedRoute);
  private readonly facade = inject(CohortContextFacade);
  private readonly dashboard = inject(CohortDashboardService);
  private readonly aiConsumption = inject(CourseAiConsumptionService);

  /**
   * Cohort of the URL. The layout route owns `:cohortId` and this page is its child, which does
   * not inherit the parameter, so it is read from the parent and follows every navigation.
   */
  private readonly routeCohortId = toSignal(
    (this.route.parent ?? this.route).paramMap.pipe(map(params => params.get(COHORT_ID_PARAM))),
    { initialValue: null },
  );

  /**
   * The cohort the requests may run for. The shared context keeps the previous cohort while the
   * next one loads, so nothing is read until the loaded cohort is the one of the URL and the user
   * may read its summary; changing cohort sends the id back to `undefined` and drops the old data.
   */
  protected readonly cohortId = computed<string | undefined>(() => {
    const id = this.routeCohortId();
    return id && this.facade.cohort()?.id === id && this.facade.canViewDashboard() ? id : undefined;
  });

  /**
   * Student and period of the tab, kept in the URL; they apply to the weekly XP and attendance, and
   * the period also to the AI usage.
   */
  protected readonly filters = createCohortDashboardFilters(this.cohortId);

  /** Enrollments, attendance, groups and team: Courses. */
  protected readonly courses = this.blockOf(
    this.dashboard.summaryResource(this.cohortId),
    summary => summary.cohortId,
  );

  /** Progress, XP and active students: Roadmap, whose `courseId` is the id of the cohort. */
  protected readonly progress = this.blockOf(
    this.dashboard.progressResource(this.cohortId),
    progress => progress.courseId,
  );

  /** XP generated per week in the period, of the cohort or of the chosen student: Roadmap. */
  protected readonly xpTimeline = this.filters.xpBlock(
    this.blockOf(
      this.dashboard.xpTimelineResource(this.filters.cohortXpId, this.filters.period),
      timeline => timeline.courseId,
    ),
  );

  /** Posts, questions, reports and activity of the community of the cohort: Community. */
  private readonly communityStats = this.dashboard.communityStatsResource(this.cohortId);
  protected readonly community = this.blockOf(this.communityStats, stats => stats.cohortId);

  /** A 404 means the cohort was not activated yet: a notice, not a failure to retry. */
  protected readonly communityNotProvisioned = computed(
    () =>
      this.community.state() === 'error' && errorStatus(this.communityStats.error()) === NOT_FOUND,
  );

  /** Student risk distribution and course approval rate: Backoffice. */
  protected readonly risk = this.blockOf(
    this.dashboard.riskResource(this.cohortId),
    riskSummary => riskSummary.courseId,
  );

  /**
   * AI tutor usage (calls, tokens, estimated cost and providers) of the period of the tab: LLM
   * service, read with the same query as the AI consumption section (T07), tutor calls only.
   */
  private readonly aiQuery = computed<CourseAiQuery | undefined>(() => {
    const cohortId = this.cohortId();
    if (!cohortId) {
      return undefined;
    }
    const { from, to } = this.filters.period();
    return { cohortId, from, to, includeNonAi: false };
  });
  protected readonly aiSummary = this.blockOf(
    this.aiConsumption.summaryResource(this.aiQuery),
    summary => summary.courseCohortId,
  );

  /** CSAT / NPS satisfaction metrics and rating distribution: Backoffice. */
  protected readonly survey = this.blockOf(
    this.dashboard.surveyKpiResource(this.cohortId),
    survey => survey.courseId,
  );

  /**
   * @param resource the request of the block
   * @param cohortOf id of the cohort an answer names, to refuse the answer of another one
   * @returns what the block needs to be drawn
   */
  private blockOf<T>(
    resource: HttpResourceRef<T | undefined>,
    cohortOf: (value: T) => string,
  ): DashboardBlock<T> {
    /** `loading` also covers the wait for the cohort of the URL, which is not an idle `ready`. */
    const state = computed<BlockState>(() => {
      const id = this.cohortId();
      if (!id) {
        return 'loading';
      }
      const requestState = blockStateOf(resource);
      if (requestState !== 'ready') {
        return requestState;
      }
      const value = resource.value();
      if (!value) {
        return 'loading';
      }
      // An answer for another cohort is never drawn here: it counts as a failed read.
      return cohortOf(value) === id ? 'ready' : 'error';
    });
    return {
      state,
      data: computed(() => (state() === 'ready' ? resource.value() : undefined)),
      forbidden: computed(() => state() === 'error' && errorStatus(resource.error()) === FORBIDDEN),
      reload: () => resource.reload(),
    };
  }
}
