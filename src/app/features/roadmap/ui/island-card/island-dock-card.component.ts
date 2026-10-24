import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericIcon,
  GenericSpinner,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { isContentStretch } from '../../domain/world-gen/from-nodes';
import type { Section } from '../../domain/world-gen/world-types';

/** Glass card of an island of the archipelago (dark: it floats over the sea scene). */
@Component({
  selector: 'app-island-dock-card',
  imports: [GenericBadge, GenericButton, GenericIcon, GenericSpinner, GenericTooltip, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="island-card" aria-live="polite">
      <div class="island-row">
        <span class="emoji-tile island-emoji">{{ emoji() }}</span>

        <div class="island-info">
          <div class="island-head">
            <h2 class="island-title">{{ section().title }}</h2>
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
            <generic-badge tone="primary" size="sm">
              {{ 'islandCard.stars' | t: { visited: visited(), total: total() } }}
            </generic-badge>
            <!-- A zone says whose it is; a unit, how many zones float around it (HU-58) -->
            @if (section().parentTitle; as unit) {
              <generic-badge tone="primary" size="sm">
                {{ 'islandCard.zoneOf' | t: { name: unit } }}
              </generic-badge>
            } @else if (section().zoneCount; as zones) {
              <generic-badge tone="primary" size="sm">
                {{ (zones === 1 ? 'islandCard.zoneOne' : 'islandCard.zoneMany') | t: { n: zones } }}
              </generic-badge>
            }
          </div>
          @if (lockedMessage(); as message) {
            <!-- The unit waits for others: the student is told which before trying to enter. -->
            <p class="island-lock" role="status">
              <generic-icon name="lock" [size]="16" />
              {{ message }}
            </p>
          }
        </div>

        <generic-tooltip
          [text]="(lockedMessage() ? 'islandCard.lockedTitle' : 'islandCard.enterTitle') | t"
        >
          <generic-button
            class="island-enter"
            variant="primary"
            [disabled]="docking() || !!lockedMessage()"
            (click)="enter.emit()"
          >
            @if (docking()) {
              <generic-spinner size="sm" />
              <span>{{ 'islandCard.docking' | t }}</span>
            } @else if (lockedMessage()) {
              <span>{{ 'islandCard.locked' | t }}</span>
            } @else {
              <span>{{ label() }}</span>
            }
          </generic-button>
        </generic-tooltip>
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
  readonly docking = input(false);
  readonly label = input('');
  /** Set when the unit cannot be entered yet: says which units to complete and blocks entering. */
  readonly lockedMessage = input<string | null>(null);
  readonly enter = output<void>();
}
