import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericSpinner } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { isContentStretch } from '../../domain/world-gen/from-nodes';
import type { Section } from '../../domain/world-gen/world-types';

/** Glass card of an island of the archipelago (dark: it floats over the sea scene). */
@Component({
  selector: 'app-island-dock-card',
  imports: [GenericBadge, GenericButton, GenericSpinner, TPipe],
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
          </div>
          @if (lockedMessage(); as message) {
            <!-- The unit waits for others: the student is told why and what to do before trying. -->
            <div class="island-lock" role="status">
              <p class="island-lock-reason">🔒 {{ message }}</p>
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
          [disabled]="docking() || !!lockedMessage()"
          [title]="(lockedMessage() ? 'islandCard.lockedTitle' : 'islandCard.enterTitle') | t"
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
      </div>
    </aside>
  `,
  styles: `
    /* Fog veil over a unit that cannot be entered yet: layers built from tokens, never plain
       opacity, so the card stays readable and the veil goes away when the unit unlocks. */
    .island-fog {
      position: absolute;
      inset: 0;
      border-radius: inherit;
      background:
        repeating-linear-gradient(
          115deg,
          color-mix(in srgb, var(--tpi-text) 7%, transparent) 0 12px,
          transparent 12px 26px
        ),
        color-mix(in srgb, var(--tpi-surface) 45%, transparent);
      backdrop-filter: blur(2px);
      pointer-events: none;
    }
    .island-lock {
      display: grid;
      gap: 0.25rem;
      margin: var(--space-2) 0 0;
      padding: 0.375rem 0.625rem;
      border-radius: var(--radius-control);
      border: 1px solid color-mix(in srgb, var(--accent-gold) 45%, transparent);
      background: color-mix(in srgb, var(--accent-gold) 12%, transparent);
      color: var(--accent-gold);
      font-size: var(--fs-small);
      font-weight: 600;
    }
    .island-lock-reason {
      margin: 0;
    }
    .island-lock-next {
      margin: 0;
      font-weight: 400;
      color: var(--tpi-text);
    }
    .island-lock-label {
      font-weight: 700;
    }
    .emoji-tile {
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      padding: 0.375rem;
      border-radius: 0.75rem;
      background: color-mix(in srgb, var(--tpi-text) 10%, transparent);
      border: 1px solid color-mix(in srgb, var(--tpi-text) 15%, transparent);
      box-shadow: inset 0 2px 4px color-mix(in srgb, var(--tpi-text) 15%, transparent);
      font-size: 1.5rem;
    }
    .island-card {
      position: fixed;
      bottom: 0.75rem;
      left: 50%;
      z-index: 30;
      width: calc(100% - 1.5rem);
      max-width: 42rem;
      padding: 0.875rem;
      overflow: hidden;
      border: 2px solid var(--accent-primary-fill);
      border-radius: 1rem;
      background: color-mix(in srgb, var(--tpi-bg) 80%, transparent);
      backdrop-filter: blur(12px);
      box-shadow: var(--shadow-card);
      color: var(--tpi-text);
      transform: translateX(-50%);
    }
    .island-row {
      position: relative;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
    }
    .island-emoji {
      width: 3rem;
      height: 3rem;
      font-size: 1.875rem;
    }
    .island-info {
      flex: 1;
      min-width: 0;
    }
    .island-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
    .island-title {
      overflow: hidden;
      font-family: var(--font-display);
      font-size: 1rem;
      font-weight: 700;
      color: var(--accent-gold-fill);
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .island-desc {
      display: -webkit-box;
      -webkit-line-clamp: 1;
      -webkit-box-orient: vertical;
      margin-top: 0.125rem;
      overflow: hidden;
      font-size: 0.75rem;
      color: var(--tpi-text-secondary);
    }
    .island-badges {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin-top: var(--space-1);
    }
    .island-enter {
      flex-shrink: 0;
      width: 100%;
    }
    @media (min-width: 640px) {
      .island-card {
        padding: var(--space-4);
      }
      .island-emoji {
        width: 3.5rem;
        height: 3.5rem;
        font-size: 2.25rem;
      }
      .island-title {
        font-size: 1.125rem;
      }
      .island-row {
        flex-wrap: nowrap;
      }
      .island-enter {
        width: auto;
      }
    }
  `,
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
  /** What the student has to do to unlock it, shown under the reason (never colour-only). */
  readonly nextStep = input<string | null>(null);
  readonly enter = output<void>();
}
