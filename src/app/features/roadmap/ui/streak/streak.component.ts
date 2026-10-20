import { Component, inject, input } from '@angular/core';
import { GenericStreakFlame } from '@2026-p4-fe/ui';
import { I18nPort, TPipe } from '../../../../core/i18n';

/**
 * Streak HUD: current streak via the institutional `generic-streak-flame`
 * and max streak as a read-only counter (HU-73, T-73.3).
 *
 * Used by the world HUD (`hex-world-page`, next to the level bar) with the student's own progress
 * from `RoadmapStore`, and by the ranking detail with the open student's progress.
 */
@Component({
  selector: 'app-streak',
  imports: [GenericStreakFlame, TPipe],
  styleUrl: './streak.component.css',
  template: `
    <span class="streak">
      <generic-streak-flame
        [days]="current()"
        [active]="current() > 0"
        [activeLabel]="activeFlameLabel"
        [lostLabel]="'roadmapShell.streakLost' | t"
      />
      @if (max() > 0) {
        <span class="streak-max tabular">{{ max() }}</span>
      }
    </span>
  `,
})
export class StreakComponent {
  readonly current = input(0);
  readonly max = input(0);

  private readonly i18n = inject(I18nPort);

  /**
   * Accessible name the kit announces from its `role="status"` region (WCAG 4.1.2): translated, so
   * it does not fall back to the Spanish-only default of the kit, and carrying the best streak, so
   * a screen reader hears both numbers once. No name is repeated on the wrapper: it is a plain
   * span, and the best streak is already visible text next to the flame.
   */
  protected readonly activeFlameLabel = (days: number): string => {
    this.i18n.lang();
    const current = this.i18n.t('roadmapShell.streak', { n: days });
    const best = this.i18n.t('roadmapShell.streakBest', { n: this.max() });
    return `${current}. ${best}`;
  };
}
