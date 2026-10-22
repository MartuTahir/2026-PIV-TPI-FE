import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericLevelBadge, GenericProgress } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type { StudentLevel } from '../../data-access/roadmap/roadmap.models';

/**
 * Student's level HUD (HU-38): level badge and an XP bar inside the current level whose visible
 * label (also its accessible name) says how much XP is missing for the next one. Purely
 * presentational and panel-less, so it sits inside the host page's own HUD bar — the level is
 * resolved by the backend and arrives ready; nothing is computed from nodes or XP here.
 * Renders nothing while `level` is empty.
 */
@Component({
  selector: 'app-level-hud',
  imports: [GenericLevelBadge, GenericProgress, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (view(); as v) {
      <div class="level-hud">
        <generic-level-badge
          [level]="v.level"
          [levelLabel]="'levelHud.level' | t"
          size="sm"
          tone="gold"
        />
        <generic-progress
          class="level-hud__bar"
          [value]="v.value"
          [max]="v.max"
          [label]="v.hint"
          tone="gold"
          size="sm"
        />
      </div>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      /* The world HUD is always a dark surface, whatever the app theme: the bar's label follows
         the HUD's own text colour instead of the theme's muted grey (unreadable in light theme). */
      --text-muted: currentColor;
    }
    .level-hud {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }
    .level-hud__bar {
      min-width: 9rem;
    }
  `,
})
export class LevelHudComponent {
  readonly level = input<StudentLevel | null | undefined>();

  private readonly i18n = inject(I18nPort);
  private readonly xpFormat = computed(
    () => new Intl.NumberFormat(this.i18n.lang() === 'en' ? 'en-US' : 'es-AR'),
  );

  protected readonly view = computed(() => {
    const lv = this.level();
    this.i18n.lang(); // re-translate the hint when the language changes
    if (!lv) return null;
    if (lv.nextLevelXp === null || lv.xpToNextLevel === null) {
      return { level: lv.level, value: 1, max: 1, hint: this.i18n.t('levelHud.max') };
    }
    const missing = lv.xpToNextLevel;
    return {
      level: lv.level,
      value: lv.totalXp - lv.currentLevelXp,
      max: lv.nextLevelXp - lv.currentLevelXp,
      hint: this.i18n.t(missing === 1 ? 'levelHud.missingOne' : 'levelHud.missing', {
        xp: this.xpFormat().format(missing),
        next: lv.level + 1,
      }),
    };
  });
}
