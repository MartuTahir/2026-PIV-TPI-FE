import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { isContentStretch } from '../../domain/world-gen/from-nodes';
import type { Section } from '../../domain/world-gen/world-types';

/** Glass card of an island of the archipelago (dark: it floats over the sea scene). */
@Component({
  selector: 'app-island-hover-card',
  imports: [GenericBadge, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="hover-card"
      [class.above]="above()"
      [class.below]="!above()"
      [style.left.px]="x()"
      [style.top.px]="y()"
    >
      @if (lockMessage()) {
        <!-- Same fog veil as the unit's card, so a locked island looks closed at a glance. -->
        <span class="hover-fog" aria-hidden="true"></span>
      }
      <div class="hover-head">
        <span class="emoji-tile">{{ emoji() }}</span>
        <div class="hover-body">
          <h3 class="hover-title">{{ section().title }}</h3>
          <div class="hover-tags">
            @if (orderLabel(); as label) {
              <generic-badge tone="primary" size="sm">{{ label }}</generic-badge>
            }
            @if (complete()) {
              <generic-badge tone="success" size="sm">
                {{ 'islandCard.completeShort' | t }}
              </generic-badge>
            }
            @if (lockMessage()) {
              <generic-badge tone="danger" size="sm">
                {{ 'islandCard.locked' | t }}
              </generic-badge>
            }
            <!-- A zone says whose it is; a unit, how many zones float around it (HU-58) -->
            @if (section().parentTitle; as unit) {
              @let zone = 'islandCard.zoneOf' | t: { name: unit };
              <generic-badge tone="primary" size="sm">
                <span class="hover-zone" [attr.title]="zone">{{ zone }}</span>
              </generic-badge>
            } @else if (section().zoneCount; as zones) {
              <generic-badge tone="primary" size="sm">
                {{ (zones === 1 ? 'islandCard.zoneOne' : 'islandCard.zoneMany') | t: { n: zones } }}
              </generic-badge>
            }
          </div>
        </div>
      </div>

      @if (section().description) {
        <p class="hover-desc">{{ section().description }}</p>
      }

      @if (lockMessage(); as message) {
        <p class="hover-lock" role="status">
          {{ message }}
        </p>
      }

      <div class="hover-stats">
        <span class="hover-stat">
          @if (towerCount() > 0 || total() === 0) {
            {{
              'islandCard.towers'
                | t
                  : {
                      n: towerCount(),
                      word:
                        (towerCount() === 1 ? 'islandCard.towerOne' : 'islandCard.towerMany') | t,
                    }
            }}
          }
          @if (towerCount() > 0 && total() > 0) {
            ·
          }
          @if (total() > 0) {
            {{
              'islandCard.contents'
                | t
                  : {
                      n: total(),
                      word:
                        (total() === 1 ? 'islandCard.contentOne' : 'islandCard.contentMany') | t,
                    }
            }}
          }
        </span>
        @if (showStars()) {
          <span class="hover-stars">{{ starsDone() }}/{{ starsTotal() }}</span>
        }
      </div>

      <div class="hover-cta">{{ 'islandCard.hoverCta' | t }}</div>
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
  readonly x = input(0);
  readonly y = input(0);
  readonly above = input(true);
  /** Place on the route, e.g. "Unit 3 of 5": the number the path shows over the island. */
  readonly orderLabel = input<string | null>(null);
  /** Set when the unit cannot be entered yet: shown as a lock badge and the reason in words. */
  readonly lockMessage = input<string | null>(null);
}
