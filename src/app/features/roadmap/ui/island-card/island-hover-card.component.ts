import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { TPipe } from '../../../../core/i18n';
import { isContentStretch } from '../../domain/world-gen/from-nodes';
import type { Section } from '../../domain/world-gen/world-types';
import { islandImage, islandLook } from './island-look';

/** The small card of an island under the cursor: the card of the bottom, with less on it. */
@Component({
  selector: 'app-island-hover-card',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="hover-card"
      [class.above]="above()"
      [class.below]="!above()"
      [style]="look()"
      [attr.data-biome]="section().biome ?? 'meadow'"
      [style.left.px]="x()"
      [style.top.px]="y()"
    >
      <span class="hover-slab" aria-hidden="true"></span>
      <span class="hover-fx" aria-hidden="true"></span>
      <span class="hover-fringe" aria-hidden="true"></span>
      @if (lockMessage()) {
        <!-- Same fog veil as the unit's card, so a locked island looks closed at a glance. -->
        <span class="hover-fog" aria-hidden="true"></span>
      }
      <div class="hover-head">
        <span class="hover-ring" aria-hidden="true">
          <span class="hover-aura"></span>
          <img class="hover-emblem" [src]="image()" alt="" />
        </span>
        <div class="hover-body">
          <h3 class="hover-title">{{ section().title }}</h3>
          <div class="hover-tags">
            @if (orderLabel(); as label) {
              <span class="hover-chip">{{ label }}</span>
            }
            @if (complete()) {
              <span class="hover-seal">{{ 'islandCard.completeShort' | t }}</span>
            }
            @if (lockMessage()) {
              <span class="hover-chip hover-chip-locked">{{ 'islandCard.locked' | t }}</span>
            }
          </div>
        </div>
      </div>

      @if (lockMessage(); as message) {
        <p class="hover-lock" role="status">
          {{ message }}
        </p>
      }

      @if (showStars()) {
        <div class="hover-progress">
          <span class="hover-bar" aria-hidden="true">
            <span class="hover-bar-fill" [style.width.%]="percent()"></span>
          </span>
          <span class="hover-stars">
            <img class="hover-star-icon" src="assets/roadmap/ui/star.svg" alt="" />
            {{ starsDone() }}/{{ starsTotal() }}
          </span>
        </div>
      }

      <div class="hover-stats">
        @if (towerCount() > 0 || total() === 0) {
          @let towersText =
            'islandCard.towers'
              | t
                : {
                    n: towerCount(),
                    word: (towerCount() === 1 ? 'islandCard.towerOne' : 'islandCard.towerMany') | t,
                  };
          <span
            class="hover-stat"
            role="img"
            [attr.aria-label]="towersText"
            [attr.title]="towersText"
          >
            <img class="hover-icon" src="assets/roadmap/ui/tower.svg" alt="" />
            {{ towerCount() }}
          </span>
        }
        @if (total() > 0) {
          @let contentsText =
            'islandCard.contents'
              | t
                : {
                    n: total(),
                    word: (total() === 1 ? 'islandCard.contentOne' : 'islandCard.contentMany') | t,
                  };
          <span
            class="hover-stat"
            role="img"
            [attr.aria-label]="contentsText"
            [attr.title]="contentsText"
          >
            <img class="hover-icon" src="assets/roadmap/ui/book.svg" alt="" />
            {{ total() }}
          </span>
        }
        <!-- A zone says whose it is; a unit, how many zones float around it (HU-58) -->
        @if (section().parentTitle; as unit) {
          @let zone = 'islandCard.zoneOf' | t: { name: unit };
          <span class="hover-stat">
            <img class="hover-icon" src="assets/roadmap/ui/zone.svg" alt="" />
            <span class="hover-zone" [attr.title]="zone">{{ zone }}</span>
          </span>
        } @else if (section().zoneCount; as zones) {
          <span class="hover-stat">
            <img class="hover-icon" src="assets/roadmap/ui/zone.svg" alt="" />
            {{ (zones === 1 ? 'islandCard.zoneOne' : 'islandCard.zoneMany') | t: { n: zones } }}
          </span>
        }
      </div>
    </div>
  `,
  styleUrl: './island-hover-card.component.css',
})
export class IslandHoverCardComponent {
  readonly section = input.required<Section>();

  /** Towers of the island: the stretch of chests of a unit without challenges is not one. */
  protected readonly towerCount = computed(
    () => this.section().modules.filter(m => !isContentStretch(m.id)).length,
  );
  readonly complete = input(false);
  readonly visited = input(0);
  readonly total = input(0);
  /** Towers (challenges) of the island the student has passed. */
  readonly passed = input(0);
  /** Stars are the student's progress: a teacher has none to show. */
  readonly showStars = input(true);
  /** Stars earned: contents read plus challenges passed. */
  protected readonly starsDone = computed(() => this.visited() + this.passed());
  /** Stars the island has: its contents plus its challenges. */
  protected readonly starsTotal = computed(() => this.total() + this.towerCount());
  /** How much of the island is done, for the bar. */
  protected readonly percent = computed(() =>
    this.starsTotal() > 0 ? Math.round((this.starsDone() / this.starsTotal()) * 100) : 0,
  );
  /** The colours of the biome of the unit. */
  protected readonly look = computed(() => islandLook(this.section().biome));
  /** The image of the biome, in the emblem. */
  protected readonly image = computed(() => islandImage(this.section().biome));
  readonly x = input(0);
  readonly y = input(0);
  readonly above = input(true);
  /** Place on the route, e.g. "Unit 3 of 5": the number the path shows over the island. */
  readonly orderLabel = input<string | null>(null);
  /** Set when the unit cannot be entered yet: shown as a lock badge and the reason in words. */
  readonly lockMessage = input<string | null>(null);
}
