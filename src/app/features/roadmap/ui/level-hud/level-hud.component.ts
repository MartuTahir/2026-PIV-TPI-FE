import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericLevelBadge, GenericProgress } from '@2026-p4-fe/ui';

import type { StudentLevel } from '../../data-access/roadmap/roadmap.models';

const XP_FORMAT = new Intl.NumberFormat('es-AR');

/**
 * Student's level HUD (HU-38): level badge, XP bar inside the current level and how much XP is
 * missing for the next one. Purely presentational and panel-less (inline), so it sits inside the
 * host page's own HUD bar — the level is resolved by the backend and arrives ready; nothing is
 * computed from nodes or XP here. Renders nothing while `level` is empty.
 */
@Component({
  selector: 'app-level-hud',
  imports: [GenericLevelBadge, GenericProgress],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (view(); as v) {
      <div class="level-hud" role="group" [attr.aria-label]="v.description">
        <generic-level-badge [level]="v.level" size="sm" tone="gold" />
        <div class="level-hud__body">
          <generic-progress [value]="v.value" [max]="v.max" tone="gold" size="sm" />
          <span class="level-hud__hint">{{ v.hint }}</span>
        </div>
      </div>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
    }
    .level-hud {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .level-hud__body {
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
      width: 9rem;
    }
    .level-hud__hint {
      font-family: var(--font-arcade);
      font-size: 0.7rem;
      line-height: 1;
      color: var(--text-primary);
      white-space: nowrap;
    }
  `,
})
export class LevelHudComponent {
  readonly level = input<StudentLevel | null | undefined>();

  protected readonly view = computed(() => {
    const lv = this.level();
    if (!lv) return null;
    if (lv.nextLevelXp === null || lv.xpToNextLevel === null) {
      return {
        level: lv.level,
        value: 1,
        max: 1,
        hint: 'Nivel máximo',
        description: `Nivel ${lv.level}, nivel máximo, ${XP_FORMAT.format(lv.totalXp)} XP`,
      };
    }
    const missing = lv.xpToNextLevel;
    const hint = `${missing === 1 ? 'Falta 1 XP' : `Faltan ${XP_FORMAT.format(missing)} XP`} para el nivel ${lv.level + 1}`;
    return {
      level: lv.level,
      value: lv.totalXp - lv.currentLevelXp,
      max: lv.nextLevelXp - lv.currentLevelXp,
      hint,
      description: `Nivel ${lv.level}. ${hint}`,
    };
  });
}
