import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericCard, GenericTitle } from '@2026-p4-fe/ui';

import { CsatKpi } from '../../data-access/csat-kpi.models';
import {
  CourseCsvButtonComponent,
  CourseCsvDownloadRequest,
} from '../course-csv-button/course-csv-button.component';

/** Title shown while the name of the course is unknown: the id is never shown instead. */
export const UNNAMED_COURSE_TITLE = 'Curso sin nombre';

/** Shown instead of a value the backend hides. */
const HIDDEN_VALUE = '–';

/** One KPI row of the card: every course shows the same four. */
interface KpiItem {
  label: string;
  value: string;
  hint: string;
}

/**
 * Presentational card of one course in the "Cursos" tab of the KPI dashboard (HU22 / S3-25),
 * built on the institutional `GenericCard`. Every course gets the same structure: its name,
 * the four CSAT KPIs as text and, when the values are hidden, the reason as text too, plus the
 * button that asks for the CSV of the course. It runs no download: it emits {@link download}.
 */
@Component({
  selector: 'app-course-kpi-card',
  imports: [CourseCsvButtonComponent, GenericCard, GenericTitle],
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

  /** Title of the card: the course name, or a neutral text while it is unknown. */
  readonly title = computed(() => this.courseName().trim() || UNNAMED_COURSE_TITLE);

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
        label: 'Satisfacción (4-5)',
        value: formatPercent(kpi.satisfiedPct),
        hint: 'Sobre respuestas emitidas',
      },
      {
        label: 'Detractores (1-2)',
        value: formatPercent(kpi.detractorPct),
        hint: 'Sobre respuestas emitidas',
      },
      { label: 'Respuestas', value: kpi.responses.toString(), hint: 'Sin abstención' },
      {
        label: 'Abstenciones',
        value: kpi.abstentions === null ? HIDDEN_VALUE : kpi.abstentions.toString(),
        hint: 'Se informan aparte',
      },
    ];
  });
}

/**
 * Formats a percentage for the card.
 *
 * @param value the percentage, or null when the backend hides it.
 * @returns the percentage with one decimal, or a dash.
 */
function formatPercent(value: number | null): string {
  return value === null ? HIDDEN_VALUE : `${value.toFixed(1)} %`;
}
