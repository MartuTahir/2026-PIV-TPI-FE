import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { KpiDashboardService } from '../../data-access/kpi-dashboard.service';
import { CourseCsvButtonComponent } from '../../ui/course-csv-button/course-csv-button.component';
import { KpiStatCardComponent } from '../../ui/kpi-stat-card/kpi-stat-card.component';

/** Star keys shown in the distribution, "1" to "5". */
const STAR_KEYS = ['1', '2', '3', '4', '5'];

/**
 * KPI dashboard page (HU13 / #322, HU22 / S3-26): the consolidated CSAT cards with the
 * sample-insufficient and course-close warnings, plus the per-star
 * distribution and course CSV export action. Data comes from the Backoffice platform endpoint.
 */
@Component({
  selector: 'app-kpi-dashboard-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    GenericTitle,
    CourseCsvButtonComponent,
    KpiStatCardComponent,
  ],
  templateUrl: './kpi-dashboard-page.component.html',
  styleUrl: './kpi-dashboard-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KpiDashboardPageComponent {
  private readonly service = inject(KpiDashboardService);

  /** Star keys of the distribution. */
  readonly stars = STAR_KEYS;

  /** Consolidated CSAT KPIs of the platform. */
  readonly kpi = this.service.kpi;

  /** Courses available in the platform report for scoped CSV download. */
  readonly courses = computed(() => {
    const list = this.service.platformKpis.value() ?? [];
    return list
      .map(entry => entry.courseId)
      .filter((id): id is string => Boolean(id && id !== 'ALL'));
  });

  /** Course currently selected for CSV download; defaults to the first available course. */
  readonly selectedCourseId = signal<string | null>(null);

  /** Active course ID for CSV download. */
  readonly activeCourseId = computed(() => this.selectedCourseId() ?? this.courses()[0] ?? null);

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
