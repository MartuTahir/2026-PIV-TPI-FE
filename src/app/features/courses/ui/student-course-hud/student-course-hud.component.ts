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
 * Gamification HUD of a student course card: lives, coins, the backpack link (row layout only)
 * and the level/XP bar when the course reports them.
 */
@Component({
  selector: 'app-student-course-hud',
  standalone: true,
  imports: [RouterLink, GenericIcon, GenericProgress, TPipe],
  templateUrl: './student-course-hud.component.html',
  styleUrl: './student-course-hud.component.css',
  host: { '[class]': 'layout()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentCourseHudComponent {
  readonly stats = input.required<StudentCourseStats>();
  /** Course the backpack link opens the inventory of. */
  readonly courseId = input.required<string>();
  /** `row` is the wide list layout (with the backpack link); `grid` the square card. */
  readonly layout = input<'row' | 'grid'>('grid');

  private readonly i18n = inject(I18nPort);

  protected readonly iconSize = computed(() => (this.layout() === 'row' ? 14 : 13));

  protected readonly formattedCoins = computed(() =>
    new Intl.NumberFormat(this.i18n.locale()).format(this.stats().coins),
  );

  protected readonly hasXpMetrics = computed(() => hasXpMetrics(this.stats()));

  protected readonly xpPercent = computed(() => xpPercent(this.stats()));

  protected readonly displayXp = computed(() => {
    const rawXp = this.stats().xp;
    if (rawXp === null || rawXp === undefined) {
      return '0 XP';
    }
    const formatted = new Intl.NumberFormat(this.i18n.locale()).format(rawXp);
    return `${formatted} XP`;
  });
}
