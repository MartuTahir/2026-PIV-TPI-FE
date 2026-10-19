import { Component, inject, input } from '@angular/core';
import { GenericStreakFlame } from '@2026-p4-fe/ui';
import { I18nPort, TPipe } from '../../../../core/i18n';

/**
 * Streak HUD: current streak via the institutional `generic-streak-flame`
 * and max streak as a read-only counter (HU-73, T-73.3).
 */
@Component({
  selector: 'app-streak',
  imports: [GenericStreakFlame, TPipe],
  template: `
    <span
      class="streak"
      [attr.aria-label]="
        ('roadmapShell.streak' | t: { n: current() }) +
        '. ' +
        ('roadmapShell.streakBest' | t: { n: max() })
      "
    >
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
  styles: `
    .streak {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
    }
    .streak-max {
      color: var(--text-muted);
      font-size: var(--fs-small);
      font-weight: 600;
    }
  `,
})
export class StreakComponent {
  readonly current = input(0);
  readonly max = input(0);

  private readonly i18n = inject(I18nPort);

  /**
   * Accessible name the flame builds for itself while the streak is alive. The kit calls it, so
   * the active language is read inside to rebuild the label when the user switches locale, and the
   * best streak is folded in so screen readers hear it instead of the kit's Spanish-only default.
   */
  protected readonly activeFlameLabel = (days: number): string => {
    this.i18n.lang();
    const current = this.i18n.t('roadmapShell.streak', { n: days });
    const best = this.i18n.t('roadmapShell.streakBest', { n: this.max() });
    return `${current}. ${best}`;
  };
}
