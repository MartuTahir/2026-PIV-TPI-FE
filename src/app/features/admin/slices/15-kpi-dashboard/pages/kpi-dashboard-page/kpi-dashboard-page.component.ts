import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { CoursePickerComponent } from '../../../../ui/course-picker/course-picker.component';
import { CsatKpi } from '../../data-access/csat-kpi.models';
import { KpiDashboardService } from '../../data-access/kpi-dashboard.service';
import { KpiStatCardComponent } from '../../ui/kpi-stat-card/kpi-stat-card.component';

/** Star keys shown in the distribution, "1" to "5". */
const STAR_KEYS = ['1', '2', '3', '4', '5'];

/**
 * KPI dashboard page (HU13 / #322): the CSAT cards with the sample-insufficient and course-close
 * warnings, plus the per-star distribution. They are the consolidated ones of the platform until
 * the admin picks a course by its name, which shows that course's. Data comes from the Backoffice
 * platform endpoint, which already answers one entry per course.
 */
@Component({
  selector: 'app-kpi-dashboard-page',
  standalone: true,
  imports: [
    CoursePickerComponent,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    GenericTitle,
    KpiStatCardComponent,
  ],
  providers: [CourseLookupService],
  templateUrl: './kpi-dashboard-page.component.html',
  styleUrl: './kpi-dashboard-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KpiDashboardPageComponent {
  private readonly service = inject(KpiDashboardService);
  private readonly courses = inject(CourseLookupService);

  /** Star keys of the distribution. */
  readonly stars = STAR_KEYS;

  /** Id of the course picked; empty for the whole platform. */
  readonly course = signal('');

  /** Ids of the courses that have KPIs, which the picker offers. */
  readonly courseIds = computed(() =>
    this.service
      .courseKpis()
      .map(entry => entry.courseId)
      .filter((id): id is string => id !== null),
  );

  /** CSAT KPIs on screen: the ones of the course picked, or the consolidated ones of the platform. */
  readonly kpi = computed<CsatKpi | null>(() => {
    const course = this.course();
    return course === ''
      ? this.service.kpi()
      : (this.service.courseKpis().find(entry => entry.courseId === course) ?? null);
  });

  /** Whether the platform KPIs are loading. */
  readonly isLoading = this.service.platformKpis.isLoading;

  /** Load failure of the platform KPIs. */
  readonly loadError = this.service.platformKpis.error;

  /** Whether the answers are below the PAR-18 threshold. */
  readonly insufficientSample = computed(() => this.kpi()?.insufficientSample ?? false);

  /** Whether the scores are only visible after the course closes. */
  readonly availableAfterCourseClose = computed(
    () => this.kpi()?.availableAfterCourseClose ?? false,
  );

  constructor() {
    // The picker names each course: ask for the names of the ones that have KPIs.
    effect(() => this.courses.request(this.courseIds()));
  }

  /**
   * Formats a percentage for a card.
   *
   * @param value the percentage or null when not shown.
   * @returns the formatted percentage or an em dash.
   */
  formatPercent(value: number | null): string {
    return value == null ? '–' : `${value.toFixed(1)} %`;
  }

  /**
   * Retries the platform KPIs load after a failure.
   */
  reload(): void {
    this.service.platformKpis.reload();
  }

  /**
   * Formats a count for a card.
   *
   * @param value the count or null while hidden.
   * @returns the formatted count or an em dash.
   */
  formatCount(value: number | null): string {
    return value == null ? '–' : value.toString();
  }
}
