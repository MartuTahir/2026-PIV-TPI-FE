import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericInsigniaIcon, type InsigniaKind } from '@2026-p4-fe/ui';

import { biomeMotion, biomeStyle } from '../../data-access/badges/badge-biome';
import type { Biome } from '../../data-access/roadmap/biomes';

/**
 * The stage a badge is celebrated on: a hexagon tile like the ones of the 3D world, in the water
 * or the sky of the biome of its unit, with the badge standing on it. Purely decorative: the
 * celebration says everything it shows in words.
 */
@Component({
  selector: 'app-badge-world-stage',
  imports: [GenericInsigniaIcon],
  templateUrl: './badge-world-stage.component.html',
  styleUrl: './badge-world-stage.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BadgeWorldStageComponent {
  readonly imageUrl = input<string>();
  readonly art = input<InsigniaKind>();
  readonly color = input<string>();
  readonly biome = input<Biome>();

  protected readonly look = computed(() => biomeStyle(this.biome()));
  protected readonly falling = computed(() => biomeMotion(this.biome()) === 'fall');
  /** The shape of the badge's image, so the shine crosses the medal and nothing around it. */
  protected readonly shape = computed(() => {
    const url = this.imageUrl();
    return url ? `url("${url}")` : null;
  });
  /** The specks around the badge. */
  protected readonly motes = Array.from({ length: 12 }, (_, index) => index);
}
