import { Component, input } from '@angular/core';
import { GenericStreakFlame } from '@2026-p4-fe/ui';
import { TPipe } from '../../../../core/i18n';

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
      <generic-streak-flame [days]="current()" [active]="current() > 0" />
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
}
