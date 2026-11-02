import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButtonStyle, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { isContentStretch } from '../../domain/world-gen/from-nodes';
import type { Section } from '../../domain/world-gen/world-types';
import { islandImage, islandLook, islandMotion } from './island-look';

/**
 * The card of an island of the archipelago: a slab of the stone of its biome with its ornament
 * growing over the corners, the emblem of the island glowing on the left, how much of it the
 * student has done, and a big button to go in.
 */
@Component({
  selector: 'app-island-dock-card',
  imports: [GenericButtonStyle, GenericIcon, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside
      class="island-card"
      [class.locked]="!!lockedMessage()"
      [class.complete]="complete()"
      aria-live="polite"
      [style]="look()"
      [attr.data-biome]="section().biome ?? 'meadow'"
    >
      <!-- The slab of stone: a layer of its own, so its shadow is not painted again with every move
           of the things that animate over it. -->
      <span class="island-slab" aria-hidden="true"></span>
      <!-- What the biome makes of the slab: an effect that moves over it, and a fringe on its edge. -->
      <span class="island-fx" aria-hidden="true"></span>
      <span class="island-fringe" aria-hidden="true"></span>
      <!-- Drawings of the biome over the face: cobwebs and bats in the cemetery. -->
      <span class="island-trim" aria-hidden="true"></span>
      @if (complete()) {
        <!-- A finished island: a shine runs over its gold rim from time to time. -->
        <span class="island-gold" aria-hidden="true"></span>
      }
      <!-- The weather of the biome: snow, embers, petals, stars... drifting over the stone. -->
      <span class="island-motes" aria-hidden="true" [class.falling]="falling()">
        @for (mote of motes; track mote) {
          <i [style.--i]="mote"></i>
        }
      </span>
      @if (lockedMessage()) {
        <!-- Fog veil of a unit the student cannot enter yet: a token-built layer, never plain
             opacity, so it disappears the moment the unit unlocks. -->
        <span class="island-fog" aria-hidden="true"></span>
      }
      <span class="island-flora" aria-hidden="true"></span>
      @if (orderLabel(); as label) {
        <!-- The place on the route, on a ribbon over the top edge: "Unit 3 of 5" -->
        <span class="island-ribbon">{{ label }}</span>
      }
      @if (section().description; as description) {
        <!-- The whole description, in a bubble over the card while its title is hovered or focused. -->
        <span class="island-tip" id="island-tip" role="tooltip">
          <strong class="island-tip-title">{{ section().title }}</strong>
          <span class="island-tip-text">{{ description }}</span>
        </span>
      }
      <div class="island-row">
        <span class="island-stage" aria-hidden="true">
          <span class="island-aura"></span>
          <img class="island-emblem" [src]="image()" alt="" />
          @if (lockedMessage()) {
            <!-- A closed unit shows its island greyed out, under a lock. -->
            <span class="island-stage-lock"><generic-icon name="lock" [size]="26" /></span>
          }
          @if (complete()) {
            <!-- A finished island wears a medal on its ring. -->
            <span class="island-medal"><generic-icon name="check" [size]="16" /></span>
          }
        </span>

        <div class="island-info">
          <div
            class="island-head"
            [attr.tabindex]="section().description ? 0 : null"
            [attr.aria-describedby]="section().description ? 'island-tip' : null"
          >
            <!-- No title attribute on purpose: the browser would draw its own dark sign with the name
                 of the unit over the card. The bubble is the only sign. -->
            <h2 class="island-title">{{ section().title }}</h2>
          </div>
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
              <!-- The star rides the end of the filled part of the bar, where the student has got to. -->
              <span class="island-track" [style.--p]="percent()">
                <span class="island-bar" aria-hidden="true" [style.--n]="segments()">
                  <span class="island-bar-fill" [style.width.%]="percent()"></span>
                </span>
                <span class="island-star-badge" aria-hidden="true">
                  <img class="island-star-icon" src="assets/roadmap/ui/star.svg" alt="" />
                </span>
              </span>
              <span class="island-stars">
                {{ 'islandCard.stars' | t: { visited: starsDone(), total: starsTotal() } }}
              </span>
            </div>
          }
          @if (!lockedMessage()) {
            <div class="island-stats">
              @if (towerCount() > 0 || total() === 0) {
                @let towersText =
                  'islandCard.towers'
                    | t
                      : {
                          n: towerCount(),
                          word:
                            (towerCount() === 1 ? 'islandCard.towerOne' : 'islandCard.towerMany')
                            | t,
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
                            (total() === 1 ? 'islandCard.contentOne' : 'islandCard.contentMany')
                            | t,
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
                @let zonesText =
                  (zones === 1 ? 'islandCard.zoneOne' : 'islandCard.zoneMany') | t: { n: zones };
                <span class="island-stat">
                  <img class="island-icon" src="assets/roadmap/ui/zone.png" alt="" />
                  {{ zonesText }}
                </span>
              }
            </div>
          }
          @if (lockedMessage(); as message) {
            <!-- The unit waits for others: the student is told which ones before trying. It takes
                 the place of the counts and is cut at two lines (the whole text is in its title). -->
            <div class="island-lock" role="status">
              <p class="island-lock-reason" [attr.title]="message">{{ message }}</p>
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
            <span>{{ complete() ? ('islandCard.review' | t) : label() }}</span>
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
  /** The notches of the bar, one for each star, unless there are too many to tell apart. */
  protected readonly segments = computed(() => (this.starsTotal() <= 24 ? this.starsTotal() : 0));
  /** How much of the island is done, for the bar. */
  protected readonly percent = computed(() =>
    this.starsTotal() > 0 ? Math.round((this.starsDone() / this.starsTotal()) * 100) : 0,
  );
  /** The colours of the biome of the unit. */
  protected readonly look = computed(() => islandLook(this.section().biome, this.complete()));
  /** Whether the specks of the weather fall (snow, petals) or rise (embers, sparks). */
  protected readonly falling = computed(() => islandMotion(this.section().biome) === 'fall');
  /** The specks of the weather. */
  protected readonly motes = Array.from({ length: 14 }, (_, index) => index);
  /** The image of the biome, in the emblem. */
  protected readonly image = computed(() => islandImage(this.section().biome));
  readonly label = input('');
  /** Place on the route, e.g. "Unit 3 of 5": the number the path shows over the island. */
  readonly orderLabel = input<string | null>(null);
  /** Set when the unit cannot be entered yet: says which units to complete and blocks entering. */
  readonly lockedMessage = input<string | null>(null);
  readonly enter = output<void>();
}
