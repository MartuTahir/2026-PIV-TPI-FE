import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericCard, GenericTitle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';
import { formatCount, formatPercent } from '../../../../utils/kpi-format.util';
import { CsatKpi } from '../../data-access/csat-kpi.models';
import {
  CourseCsvButtonComponent,
  CourseCsvDownloadRequest,
} from '../course-csv-button/course-csv-button.component';

/** One KPI row of the card: every course shows the same four. */
interface KpiItem {
  /** Translation key of the name of the KPI. */
  labelKey: string;
  value: string;
  /** Translation key of the clarification under the value. */
  hintKey: string;
}

/**
 * Presentational card of one course in the "Cursos" tab of the KPI dashboard (HU22 / S3-25),
 * built on the institutional `GenericCard`. Every course gets the same structure: its name,
 * the four CSAT KPIs as text and, when the values are hidden, the reason as text too, plus the
 * button that asks for the CSV of the course. It runs no download: it emits {@link download}.
 */
@Component({
  selector: 'app-course-kpi-card',
  imports: [CourseCsvButtonComponent, GenericCard, GenericTitle, TPipe],
  templateUrl: './course-kpi-card.component.html',
  styleUrl: './course-kpi-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseKpiCardComponent {
  /** CSAT KPIs of the course. */
  readonly kpi = input.required<CsatKpi>();

  /** Readable name of the course; empty while the lookup has not answered. The id is never shown. */
  readonly courseName = input('');

  /** Start of the period the CSV covers (ISO date). */
  readonly from = input<string | undefined>(undefined);

  /** End of the period the CSV covers (ISO date). */
  readonly to = input<string | undefined>(undefined);

  /** Whether the period on screen is invalid, which blocks the CSV download. */
  readonly periodInvalid = input(false);

  /** Whether something else blocks the download, e.g. another course is being downloaded. */
  readonly disabled = input(false);

  /** Whether the CSV of this course is being downloaded. */
  readonly downloading = input(false);

  /** Emitted when the user asks for the CSV of this course. */
  readonly download = output<CourseCsvDownloadRequest>();

  /** The course name without blanks; empty while it is unknown, and then the card says so. */
  readonly name = computed(() => this.courseName().trim());

  /** Whether the CSV button is blocked: the period is invalid or another download is running. */
  readonly downloadBlocked = computed(() => this.periodInvalid() || this.disabled());

  /** Whether the answers are below the PAR-18 threshold. */
  readonly insufficientSample = computed(() => this.kpi().insufficientSample);

  /** Whether the scores are only visible after the course closes. */
  readonly availableAfterCourseClose = computed(() => this.kpi().availableAfterCourseClose);

  /** The four KPIs, in the order of the "General" tab. */
  readonly items = computed<KpiItem[]>(() => {
    const kpi = this.kpi();
    return [
      {
        labelKey: 'admin.kpiDashboard.kpi.satisfaction.label',
        value: formatPercent(kpi.satisfiedPct),
        hintKey: 'admin.kpiDashboard.kpi.satisfaction.hint',
      },
      {
        labelKey: 'admin.kpiDashboard.kpi.detractors.label',
        value: formatPercent(kpi.detractorPct),
        hintKey: 'admin.kpiDashboard.kpi.detractors.hint',
      },
      {
        labelKey: 'admin.kpiDashboard.kpi.responses.label',
        value: kpi.responses.toString(),
        hintKey: 'admin.kpiDashboard.kpi.responses.hint',
      },
      {
        labelKey: 'admin.kpiDashboard.kpi.abstentions.label',
        value: formatCount(kpi.abstentions),
        hintKey: 'admin.kpiDashboard.kpi.abstentions.hint',
      },
    ];
  });
}
