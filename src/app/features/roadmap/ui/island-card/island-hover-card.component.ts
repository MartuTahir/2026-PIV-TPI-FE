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
          </div>
        </div>
      </div>

      @if (section().description) {
        <p class="hover-desc">{{ section().description }}</p>
      }

      @if (lockMessage(); as message) {
        <p class="hover-lock" role="status">🔒 {{ message }}</p>
      }

      <div class="hover-stats">
        <span class="hover-stat">
          🏰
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
        <span class="hover-stars">⭐ {{ visited() }}/{{ total() }}</span>
      </div>

      <div class="hover-cta">{{ 'islandCard.hoverCta' | t }}</div>
    </div>
  `,
  styles: `
    .hover-card {
      position: fixed;
      z-index: 30;
      width: 18rem;
      padding: 0.875rem;
      overflow: hidden;
      border-radius: 1rem;
      background: color-mix(in srgb, var(--tpi-bg) 90%, transparent);
      border: 1px solid color-mix(in srgb, var(--accent-gold) 50%, transparent);
      backdrop-filter: blur(12px);
      box-shadow: var(--shadow-card);
      color: var(--tpi-text);
      transform: translateX(-50%);
      transition: opacity 0.15s;
      pointer-events: none;
    }
    /* Fog veil of a locked unit: token-built layers above the card surface, below its content. */
    .hover-fog {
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
    }
    .hover-head,
    .hover-desc,
    .hover-lock,
    .hover-stats,
    .hover-cta {
      position: relative;
    }
    .hover-lock {
      margin-bottom: var(--space-2);
      padding: 0.25rem 0.5rem;
      border-radius: var(--radius-control);
      border: 1px solid color-mix(in srgb, var(--accent-gold) 45%, transparent);
      background: color-mix(in srgb, var(--accent-gold) 12%, transparent);
      font-family: var(--font-ui);
      font-size: var(--fs-micro);
      font-weight: 600;
      color: var(--accent-gold);
      overflow-wrap: anywhere;
    }
    .hover-card.above {
      transform: translate(-50%, -100%);
      margin-top: -1rem;
    }
    .hover-card.below {
      margin-top: var(--space-4);
    }
    .hover-head {
      display: flex;
      align-items: center;
      gap: 0.625rem;
      margin-bottom: var(--space-2);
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
    .hover-body {
      flex: 1;
      min-width: 0;
    }
    .hover-title {
      overflow: hidden;
      font-family: var(--font-display);
      font-size: 0.9375rem;
      font-weight: 700;
      color: var(--accent-gold);
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .hover-tags {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      margin-top: 0.125rem;
    }
    .hover-desc {
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      margin-bottom: var(--space-2);
      overflow: hidden;
      font-family: var(--font-ui);
      font-size: 0.75rem;
      line-height: 1.5;
      color: var(--tpi-text-secondary);
    }
    .hover-stats {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
      padding-top: 0.375rem;
      border-top: 1px solid color-mix(in srgb, var(--tpi-text) 10%, transparent);
      font-family: var(--font-ui);
      font-size: 0.6875rem;
      color: var(--tpi-text-secondary);
    }
    .hover-stat {
      display: flex;
      align-items: center;
      gap: var(--space-1);
    }
    .hover-stars {
      font-family: var(--font-ui);
      font-size: 0.6875rem;
      font-weight: 700;
      color: var(--accent-gold);
    }
    .hover-cta {
      margin-top: var(--space-2);
      padding: 0.125rem 0;
      border: 1px solid color-mix(in srgb, var(--accent-primary) 20%, transparent);
      border-radius: 0.25rem;
      background: color-mix(in srgb, var(--tpi-bg) 40%, transparent);
      font-family: var(--font-ui);
      font-size: 0.6875rem;
      text-align: center;
      color: color-mix(in srgb, var(--accent-primary) 90%, transparent);
    }
  `,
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
  readonly x = input(0);
  readonly y = input(0);
  readonly above = input(true);
  /** Set when the unit cannot be entered yet: shown as a lock badge and the reason in words. */
  readonly lockMessage = input<string | null>(null);
}
