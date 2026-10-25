import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';

import { TPipe } from '../../../../core/i18n';
import { BlockState, blockStateOf } from '../../../../core/utils/block-state';
import { CourseTabHeaderComponent } from '../../../../shared/ui/course-tab-header/course-tab-header.component';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortDashboardService } from '../../data-access/cohort-dashboard.service';
import { CohortSummary } from '../../data-access/cohort-dashboard.models';
import { COHORT_ID_PARAM } from '../../data-access/cohort-membership.guard';
import { errorStatus } from '../../data-access/http-error.utils';
import { CohortCoursesSummaryComponent } from '../../ui/cohort-courses-summary/cohort-courses-summary.component';

/** Status Courses and Roadmap answer to someone who may not read the summary of the cohort. */
const FORBIDDEN = 403;

/**
 * Summary tab of a cohort: the counters of the whole cohort, one block per source so a failure in
 * one leaves the others usable. This page decides *when* a request may run and keeps the answer of
 * one cohort from showing on another; the blocks only draw what they are given.
 */
@Component({
  selector: 'app-cohort-dashboard-page',
  imports: [CohortCoursesSummaryComponent, CourseTabHeaderComponent, TPipe],
  templateUrl: './cohort-dashboard-page.component.html',
  styleUrl: './cohort-dashboard-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortDashboardPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly facade = inject(CohortContextFacade);
  private readonly dashboard = inject(CohortDashboardService);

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

  private readonly summary = this.dashboard.summaryResource(this.cohortId);

  /** `loading` also covers the wait for the cohort of the URL, which is not an idle `ready`. */
  protected readonly summaryState = computed<BlockState>(() => {
    const id = this.cohortId();
    if (!id) {
      return 'loading';
    }
    const state = blockStateOf(this.summary);
    if (state !== 'ready') {
      return state;
    }
    const value = this.summary.value();
    if (!value) {
      return 'loading';
    }
    // An answer for another cohort is never drawn here: it counts as a failed read.
    return value.cohortId === id ? 'ready' : 'error';
  });

  /** The counters, only once they are those of this cohort. */
  protected readonly summaryData = computed<CohortSummary | undefined>(() =>
    this.summaryState() === 'ready' ? this.summary.value() : undefined,
  );

  protected readonly summaryForbidden = computed<boolean>(
    () => this.summaryState() === 'error' && errorStatus(this.summary.error()) === FORBIDDEN,
  );

  protected reloadSummary(): void {
    this.summary.reload();
  }
}
