import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericIcon, GenericProgress } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  StudentCourseStats,
  hasXpMetrics,
  xpPercent,
} from '../../data-access/student-courses.models';

/**
 * The student's panel of the course header: lives, coins and level/XP when the economy answered,
 * and always the link to the course backpack.
 */
@Component({
  selector: 'app-cohort-student-panel',
  standalone: true,
  imports: [RouterLink, GenericIcon, GenericProgress, TPipe],
  templateUrl: './cohort-student-panel.component.html',
  styleUrl: './cohort-student-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortStudentPanelComponent {
  /** `null` while the course economy has not answered. */
  readonly stats = input<StudentCourseStats | null>(null);
  /** Course the backpack link opens the inventory of. */
  readonly courseId = input.required<string>();

  private readonly i18n = inject(I18nPort);

  protected readonly formattedCoins = computed(() =>
    new Intl.NumberFormat(this.i18n.locale()).format(this.stats()?.coins ?? 0),
  );

  protected readonly hasXpMetrics = computed(() => {
    const stats = this.stats();
    return stats !== null && hasXpMetrics(stats);
  });

  protected readonly xpPercent = computed(() => {
    const stats = this.stats();
    return stats ? xpPercent(stats) : 0;
  });
}
