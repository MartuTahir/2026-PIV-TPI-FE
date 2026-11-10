import { Component, inject, input } from '@angular/core';
import { GenericStreakFlame } from '@2026-p4-fe/ui';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { MAX_STREAK_LENGTH } from '../../../courses/data-access/course-streaks.view';

/**
 * Streak HUD: current streak via the institutional `generic-streak-flame`
 * and max streak as a read-only counter (HU-73, T-73.3).
 *
 * Used by the worlds screen (`worlds-page`, next to the level bar) with the student's own progress
 * from `RoadmapStore`, and by the ranking detail with the open student's progress.
 *
 * Known kit gap (T-73.3): `generic-streak-flame` prints its day unit hardcoded in Spanish
 * (`{{ days() === 1 ? 'día' : 'días' }}`), with no input to localize it. The `activeLabel` only
 * fixes the accessible name, so in English the SR hears "3 day streak" while the eye reads
 * "3 días". Until a localized-unit API (e.g. `dayUnit`/`daysUnit`) ships, the visible unit stays
 * Spanish-only. TODO(ui-kit#191): pass the translated unit once the kit exposes it.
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
  private readonly currentInput = input(0, { alias: 'current' });
  private readonly maxInput = input(0, { alias: 'max' });
  readonly current = () => Math.min(this.currentInput(), MAX_STREAK_LENGTH);
  readonly max = () => Math.min(this.maxInput(), MAX_STREAK_LENGTH);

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
