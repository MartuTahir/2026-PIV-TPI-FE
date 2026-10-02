import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { GenericCallout, GenericEmptyState } from '@2026-p4-fe/ui';

import { KpiDashboardService } from '../../data-access/kpi-dashboard.service';
import { KpiStatCardComponent } from '../../ui/kpi-stat-card/kpi-stat-card.component';

/** Star keys shown in the distribution, "1" to "5". */
const STAR_KEYS = ['1', '2', '3', '4', '5'];

/**
 * KPI dashboard page (HU13 / #322): CSAT cards with the sample-insufficient
 * and course-close warnings, plus the per-star distribution. Until the HU13
 * endpoint lands it renders the service stub.
 */
@Component({
  selector: 'app-kpi-dashboard-page',
  standalone: true,
  imports: [GenericCallout, GenericEmptyState, KpiStatCardComponent],
  templateUrl: './kpi-dashboard-page.component.html',
  styleUrl: './kpi-dashboard-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KpiDashboardPageComponent {
  private readonly service = inject(KpiDashboardService);

  /** Star keys of the distribution. */
  readonly stars = STAR_KEYS;

  /** Whether the page renders stub data while the HU13 endpoint is absent. */
  readonly useStub = this.service.useStub;

  /** Current CSAT KPIs. */
  readonly kpi = this.service.kpi;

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
    return value == null ? '—' : `${value.toFixed(1)} %`;
  }
}
