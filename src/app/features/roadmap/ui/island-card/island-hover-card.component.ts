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
          </div>
        </div>
      </div>

      @if (section().description) {
        <p class="hover-desc">{{ section().description }}</p>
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
      padding: calc(var(--space-3) + (var(--space-1) / 2));
      border-radius: var(--radius-card);
      background: color-mix(in srgb, var(--tpi-bg) 90%, transparent);
      border: 1px solid color-mix(in srgb, var(--accent-gold) 50%, transparent);
      backdrop-filter: blur(12px);
      box-shadow: var(--shadow-card);
      color: var(--tpi-text);
      transform: translateX(-50%);
      transition: opacity 0.15s;
      pointer-events: none;
    }
    .hover-card.above {
      transform: translate(-50%, -100%);
      margin-top: -var(--space-4);
    }
    .hover-card.below {
      margin-top: var(--space-4);
    }
    .hover-head {
      display: flex;
      align-items: center;
      gap: calc(var(--space-2) + (var(--space-1) / 2));
      margin-bottom: var(--space-2);
    }
    .emoji-tile {
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      padding: calc(var(--space-1) * 1.5);
      border-radius: var(--radius-card);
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
      gap: calc(var(--space-1) * 1.5);
      margin-top: calc(var(--space-1) / 2);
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
      padding-top: calc(var(--space-1) * 1.5);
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
      padding: calc(var(--space-1) / 2) 0;
      border: 1px solid color-mix(in srgb, var(--accent-primary) 20%, transparent);
      border-radius: var(--radius-control);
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
}
