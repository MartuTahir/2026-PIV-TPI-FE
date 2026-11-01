import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButtonStyle, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { isContentStretch } from '../../domain/world-gen/from-nodes';
import type { Section } from '../../domain/world-gen/world-types';
import { islandLook } from './island-look';

/** Card of an island of the archipelago, in the colours of its biome. */
@Component({
  selector: 'app-island-dock-card',
  imports: [GenericButtonStyle, GenericIcon, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside
      class="island-card"
      aria-live="polite"
      [style]="look()"
      [attr.data-biome]="section().biome ?? 'meadow'"
    >
      @if (lockedMessage()) {
        <!-- Fog veil of a unit the student cannot enter yet: a token-built layer, never plain
             opacity, so it disappears the moment the unit unlocks. -->
        <span class="island-fog" aria-hidden="true"></span>
      }
      <span class="island-deco" aria-hidden="true"></span>
      @if (orderLabel(); as label) {
        <!-- The place on the route, on a ribbon over the top edge: "Unit 3 of 5" -->
        <span class="island-ribbon">{{ label }}</span>
      }
      <div class="island-row">
        <span class="island-emoji" aria-hidden="true">{{ emoji() }}</span>

        <div class="island-info">
          <div class="island-head">
            <h2 class="island-title">{{ section().title }}</h2>
            @if (complete()) {
              <span class="island-seal">{{ 'islandCard.complete' | t }}</span>
            }
          </div>
          @if (section().description; as description) {
            <p class="island-desc">{{ description }}</p>
          }
          @if (showStars()) {
            <!-- The stars are the progress of the student: contents read plus challenges passed. -->
            <div
              class="island-progress"
              role="progressbar"
              aria-valuemin="0"
              [attr.aria-valuemax]="starsTotal()"
              [attr.aria-valuenow]="starsDone()"
              [attr.aria-label]="
                'islandCard.stars' | t: { visited: starsDone(), total: starsTotal() }
              "
            >
              <span class="island-bar" aria-hidden="true">
                <span class="island-bar-fill" [style.width.%]="percent()"></span>
              </span>
              <span class="island-stars">
                <img class="island-star-icon" src="assets/roadmap/ui/star.png" alt="" />
                {{ 'islandCard.stars' | t: { visited: starsDone(), total: starsTotal() } }}
              </span>
            </div>
          }
          <div class="island-stats">
            @if (towerCount() > 0 || total() === 0) {
              @let towersText =
                'islandCard.towers'
                  | t
                    : {
                        n: towerCount(),
                        word:
                          (towerCount() === 1 ? 'islandCard.towerOne' : 'islandCard.towerMany') | t,
                      };
              <span class="island-stat">
                <img class="island-icon" src="assets/roadmap/ui/tower.png" alt="" />
                {{ towersText }}
              </span>
            }
            @if (total() > 0) {
              @let contentsText =
                'islandCard.contents'
                  | t
                    : {
                        n: total(),
                        word:
                          (total() === 1 ? 'islandCard.contentOne' : 'islandCard.contentMany') | t,
                      };
              <span class="island-stat">
                <img class="island-icon" src="assets/roadmap/ui/book.png" alt="" />
                {{ contentsText }}
              </span>
            }
            <!-- A zone says whose it is; a unit, how many zones float around it (HU-58) -->
            @if (section().parentTitle; as unit) {
              @let zone = 'islandCard.zoneOf' | t: { name: unit };
              <span class="island-stat">
                <img class="island-icon" src="assets/roadmap/ui/zone.png" alt="" />
                <span class="island-zone" [attr.title]="zone">{{ zone }}</span>
              </span>
            } @else if (section().zoneCount; as zones) {
              <span class="island-stat">
                <img class="island-icon" src="assets/roadmap/ui/zone.png" alt="" />
                {{ (zones === 1 ? 'islandCard.zoneOne' : 'islandCard.zoneMany') | t: { n: zones } }}
              </span>
            }
          </div>
          @if (lockedMessage(); as message) {
            <!-- The unit waits for others: the student is told why and what to do before trying. -->
            <div class="island-lock" role="status">
              <p class="island-lock-reason">
                <generic-icon name="lock" [size]="16" />
                {{ message }}
              </p>
              @if (nextStep(); as step) {
                <p class="island-lock-next">
                  <span class="island-lock-label">{{ 'islandCard.nextStepLabel' | t }}</span>
                  {{ step }}
                </p>
              }
            </div>
          }
        </div>

        <button
          genericButton
          variant="primary"
          class="island-enter"
          type="button"
          [disabled]="!!lockedMessage()"
          (click)="enter.emit()"
        >
          @if (lockedMessage()) {
            <span>{{ 'islandCard.locked' | t }}</span>
          } @else {
            <span>{{ label() }}</span>
          }
        </button>
      </div>
    </aside>
  `,
  styleUrl: './island-dock-card.component.css',
})
export class IslandDockCardComponent {
  readonly section = input.required<Section>();

  /** Towers of the island: the stretch of chests of a unit without challenges is not one. */
  protected readonly towerCount = computed(
    () => this.section().modules.filter(m => !isContentStretch(m.id)).length,
  );
  readonly emoji = input.required<string>();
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
  readonly label = input('');
  /** Place on the route, e.g. "Unit 3 of 5": the number the path shows over the island. */
  readonly orderLabel = input<string | null>(null);
  /** Set when the unit cannot be entered yet: says which units to complete and blocks entering. */
  readonly lockedMessage = input<string | null>(null);
  /** What the student has to do to unlock it, shown under the reason (never colour-only). */
  readonly nextStep = input<string | null>(null);
  readonly enter = output<void>();
}
