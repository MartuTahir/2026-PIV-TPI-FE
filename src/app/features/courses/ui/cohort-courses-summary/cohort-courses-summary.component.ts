import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericCard, GenericSkeleton, GenericStat } from '@2026-p4-fe/ui';

import { BlockState } from '../../../../core/utils/block-state';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { CohortSummary } from '../../data-access/cohort-dashboard.models';
import {
  CohortAttendanceView,
  CohortEnrollmentView,
  formatPercent,
  toAttendanceView,
  toEnrollmentView,
} from '../../data-access/cohort-dashboard.view';

/** Prefix of the texts of this block in the dictionaries. */
const KEYS = 'dashboards.course.summary';

/**
 * The enrollment and attendance cards of the cohort summary, with the numbers Courses counts.
 * Presentational: the page decides when to read and what state the request is in, and this only
 * draws it and asks to try again. A count of zero is drawn as 0; whatever Courses could not
 * calculate is explained in words and never drawn as 0.
 */
@Component({
  selector: 'app-cohort-courses-summary',
  imports: [ErrorStateComponent, GenericCard, GenericSkeleton, GenericStat, TPipe],
  templateUrl: './cohort-courses-summary.component.html',
  styleUrl: './cohort-courses-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortCoursesSummaryComponent {
  private readonly i18n = inject(I18nPort);

  /** How the request of the counters is doing. */
  readonly state = input.required<BlockState>();
  /** The counters; only read while `state` is `ready`. */
  readonly summary = input<CohortSummary>();
  /** The request was refused (403): there is nothing to retry. */
  readonly forbidden = input(false);
  readonly retry = output<void>();

  protected readonly enrollment = computed<CohortEnrollmentView | null>(() => {
    const summary = this.summary();
    return summary ? toEnrollmentView(summary) : null;
  });

  protected readonly attendance = computed<CohortAttendanceView | null>(() => {
    const summary = this.summary();
    return summary ? toAttendanceView(summary) : null;
  });

  /** The attendance average as text: the percent, or "not available" with the reason below it. */
  protected readonly attendanceAverage = computed<{ value: string; hint: string }>(() => {
    const average = this.attendance()?.average;
    const locale = this.i18n.locale();
    if (average?.kind === 'value') {
      return { value: formatPercent(average.percent, locale), hint: '' };
    }
    const reason = average?.kind ?? 'unavailable';
    return {
      value: this.i18n.t(`${KEYS}.attendance.notAvailable`),
      hint: this.i18n.t(`${KEYS}.attendance.reason.${reason}`),
    };
  });

  protected readonly generatedAt = computed<string>(() => {
    const generatedAt = this.summary()?.generatedAt;
    const date = generatedAt ? new Date(generatedAt) : null;
    if (!date || Number.isNaN(date.getTime())) {
      return '';
    }
    return new Intl.DateTimeFormat(this.i18n.locale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  });

  protected readonly unfinishedHint = computed<string>(() => {
    // `t()` alone does not follow the language; reading it here makes the hint follow it.
    this.i18n.lang();
    const days = this.enrollment()?.registrationAlertDays;
    return days === null || days === undefined
      ? this.i18n.t(`${KEYS}.enrollment.unfinishedHint`)
      : this.i18n.t(`${KEYS}.enrollment.unfinishedHintDays`, { days });
  });

  private readonly numbers = computed(() => new Intl.NumberFormat(this.i18n.locale()));

  protected count(value: number): string {
    return this.numbers().format(value);
  }
}
