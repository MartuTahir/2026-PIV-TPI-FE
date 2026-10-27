import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericEmptyState,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { RiskLevel } from '../../../admin/data-access/reports.models';
import { RiskTrend } from '../../../admin/slices/16-teacher-panel/data-access/teacher-panel.models';
import {
  ProgressBlockState,
  RiskProgress,
  progressStateSummaryKey,
} from '../../data-access/student-progress.view';

/** Tone of the badge of a risk level. The level is always spelled out too, never only a color. */
type RiskTone = 'success' | 'gold' | 'danger';

/**
 * Academic risk of one student, for the professor who reads their progress. It has its own loading,
 * error and empty state because the risk comes from Backoffice, a different source than the rest of
 * the screen. The page owns the data; this component only draws it and asks for a retry.
 */
@Component({
  selector: 'app-student-staff-risk',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericEmptyState,
    GenericSkeleton,
    TPipe,
  ],
  templateUrl: './student-staff-risk.component.html',
  styleUrl: './student-staff-risk.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentStaffRiskComponent {
  private readonly i18n = inject(I18nPort);

  /** Risk of the student; `null` when Backoffice has no row for them. */
  readonly risk = input.required<RiskProgress | null>();

  /** State of the risk read. */
  readonly state = input.required<ProgressBlockState>();

  /** Asks the page to reload the risk. */
  readonly retry = output<void>();

  /** One line under the title while the section is closed: the level and how many factors back it. */
  protected readonly summary = computed<string>(() => {
    this.i18n.lang();
    const risk = this.risk();
    const pendingKey = progressStateSummaryKey(this.state());
    if (pendingKey) return this.i18n.t(pendingKey);
    if (this.state() !== 'ready' || !risk?.level) {
      return '';
    }
    const level = this.i18n.t(this.levelKey(risk.level));
    return risk.factors.length === 0
      ? level
      : this.i18n.t('dashboard.studentProgress.staff.risk.summary', {
          level,
          count: risk.factors.length,
        });
  });

  /** The instant the risk was computed, short date and time in the active language. */
  protected formatDate(iso: string): string {
    const date = new Date(iso);
    return Number.isNaN(date.getTime())
      ? ''
      : new Intl.DateTimeFormat(this.i18n.locale(), {
          dateStyle: 'short',
          timeStyle: 'short',
        }).format(date);
  }

  /** Tone of the badge of a level. */
  protected levelTone(level: RiskLevel): RiskTone {
    switch (level) {
      case 'RED':
        return 'danger';
      case 'YELLOW':
        return 'gold';
      case 'GREEN':
        return 'success';
    }
  }

  /** i18n key of the words of a level. */
  protected levelKey(level: RiskLevel): string {
    switch (level) {
      case 'RED':
        return 'dashboard.studentProgress.staff.risk.level.high';
      case 'YELLOW':
        return 'dashboard.studentProgress.staff.risk.level.medium';
      case 'GREEN':
        return 'dashboard.studentProgress.staff.risk.level.low';
    }
  }

  /** i18n key of how the risk moved since the previous computation. */
  protected trendKey(trend: RiskTrend): string {
    switch (trend) {
      case 'WORSENED':
        return 'dashboard.studentProgress.staff.risk.trend.worsened';
      case 'IMPROVED':
        return 'dashboard.studentProgress.staff.risk.trend.improved';
      case 'SAME':
        return 'dashboard.studentProgress.staff.risk.trend.same';
      case 'UNKNOWN':
        return 'dashboard.studentProgress.staff.risk.trend.unknown';
    }
  }
}
