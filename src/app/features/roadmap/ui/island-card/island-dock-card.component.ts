import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { isContentStretch } from '../../domain/world-gen/from-nodes';
import type { Section } from '../../domain/world-gen/world-types';

/** Glass card of an island of the archipelago (dark: it floats over the sea scene). */
@Component({
  selector: 'app-island-dock-card',
  imports: [GenericBadge, GenericButton, GenericIcon, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="island-card" aria-live="polite">
      @if (lockedMessage()) {
        <!-- Fog veil of a unit the student cannot enter yet: a token-built layer, never plain
             opacity, so it disappears the moment the unit unlocks. -->
        <span class="island-fog" aria-hidden="true"></span>
      }
      <div class="island-row">
        <span class="emoji-tile island-emoji">{{ emoji() }}</span>

        <div class="island-info">
          <div class="island-head">
            <h2 class="island-title">{{ section().title }}</h2>
            @if (orderLabel(); as label) {
              <span class="island-order">{{ label }}</span>
            }
            @if (complete()) {
              <generic-badge tone="success" size="sm">
                {{ 'islandCard.complete' | t }}
              </generic-badge>
            }
          </div>
          <p class="island-desc">{{ section().description || ('islandCard.noDescription' | t) }}</p>
          <div class="island-badges">
            <generic-badge tone="primary" size="sm">
              @if (towerCount() > 0 || total() === 0) {
                {{
                  'islandCard.towers'
                    | t
                      : {
                          n: towerCount(),
                          word:
                            (towerCount() === 1 ? 'islandCard.towerOne' : 'islandCard.towerMany')
                            | t,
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
                            (total() === 1 ? 'islandCard.contentOne' : 'islandCard.contentMany')
                            | t,
                        }
                }}
              }
            </generic-badge>
            @if (showStars()) {
              <generic-badge tone="primary" size="sm">
                {{ 'islandCard.stars' | t: { visited: starsDone(), total: starsTotal() } }}
              </generic-badge>
            }
            <!-- A zone says whose it is; a unit, how many zones float around it (HU-58) -->
            @if (section().parentTitle; as unit) {
              @let zone = 'islandCard.zoneOf' | t: { name: unit };
              <generic-badge tone="primary" size="sm">
                <span class="island-zone" [attr.title]="zone">{{ zone }}</span>
              </generic-badge>
            } @else if (section().zoneCount; as zones) {
              <generic-badge tone="primary" size="sm">
                {{ (zones === 1 ? 'islandCard.zoneOne' : 'islandCard.zoneMany') | t: { n: zones } }}
              </generic-badge>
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

        <generic-button
          class="island-enter"
          variant="primary"
          [disabled]="!!lockedMessage()"
          (click)="enter.emit()"
        >
          @if (lockedMessage()) {
            <span>{{ 'islandCard.locked' | t }}</span>
          } @else {
            <span>{{ label() }}</span>
          }
        </generic-button>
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
  readonly label = input('');
  /** Place on the route, e.g. "Unit 3 of 5": the number the path shows over the island. */
  readonly orderLabel = input<string | null>(null);
  /** Set when the unit cannot be entered yet: says which units to complete and blocks entering. */
  readonly lockedMessage = input<string | null>(null);
  /** What the student has to do to unlock it, shown under the reason (never colour-only). */
  readonly nextStep = input<string | null>(null);
  readonly enter = output<void>();
}
