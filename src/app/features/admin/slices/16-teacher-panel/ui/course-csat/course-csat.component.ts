import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericCallout, GenericEmptyState, GenericStat } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';
import { RegionalFormatService } from '../../../../../../core/format';
import { CsatKpi, csatKpiStatus } from '../../../15-kpi-dashboard/data-access/csat-kpi.models';

/** Course survey summary, using the same privacy states as the KPI dashboard. */
@Component({
  selector: 'app-teacher-course-csat',
  imports: [GenericCallout, GenericEmptyState, GenericStat, TPipe],
  templateUrl: './course-csat.component.html',
  styleUrl: './course-csat.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherCourseCsatComponent {
  readonly kpi = input.required<CsatKpi>();
  readonly status = computed(() => csatKpiStatus(this.kpi()));
  private readonly format = inject(RegionalFormatService);

  formatPercent(value: number | null): string {
    return value === null ? '\u2013' : `${this.format.number(value, '1.1-1')} %`;
  }

  formatCount(value: number): string {
    return this.format.number(value, '1.0-0');
  }
}
