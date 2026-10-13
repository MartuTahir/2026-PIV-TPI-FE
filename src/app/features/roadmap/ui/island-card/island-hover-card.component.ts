import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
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
            <generic-badge tone="gold" size="sm">{{ biomeLabel() }}</generic-badge>
            @if (complete()) {
              <generic-badge tone="green" size="sm">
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
          {{
            'islandCard.towers'
              | t
                : {
                    n: section().modules.length,
                    word:
                      (section().modules.length === 1
                        ? 'islandCard.towerOne'
                        : 'islandCard.towerMany'
                      ) | t,
                  }
          }}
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
      border-radius: 1rem;
      background: rgb(2 6 23 / 0.9);
      border: 1px solid rgb(251 191 36 / 0.5);
      backdrop-filter: blur(12px);
      box-shadow: 0 25px 50px -12px rgb(0 0 0 / 0.5);
      color: #fff;
      transform: translateX(-50%);
      transition: opacity 0.15s;
      pointer-events: none;
    }
    .hover-card.above {
      transform: translate(-50%, -100%);
      margin-top: -1rem;
    }
    .hover-card.below {
      margin-top: 1rem;
    }
    .hover-head {
      display: flex;
      align-items: center;
      gap: 0.625rem;
      margin-bottom: 0.5rem;
    }
    .emoji-tile {
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      padding: 0.375rem;
      border-radius: 0.75rem;
      background: rgb(255 255 255 / 0.1);
      border: 1px solid rgb(255 255 255 / 0.15);
      box-shadow: inset 0 2px 4px rgb(0 0 0 / 0.3);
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
      color: #fcd34d;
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
      margin-bottom: 0.5rem;
      overflow: hidden;
      font-family: var(--font-ui);
      font-size: 0.75rem;
      line-height: 1.5;
      color: #cbd5e1;
    }
    .hover-stats {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      padding-top: 0.375rem;
      border-top: 1px solid rgb(255 255 255 / 0.1);
      font-family: var(--font-ui);
      font-size: 0.6875rem;
      color: #cbd5e1;
    }
    .hover-stat {
      display: flex;
      align-items: center;
      gap: 0.25rem;
    }
    .hover-stars {
      font-family: var(--font-ui);
      font-size: 0.6875rem;
      font-weight: 700;
      color: #fcd34d;
    }
    .hover-cta {
      margin-top: 0.5rem;
      padding: 0.125rem 0;
      border: 1px solid rgb(14 165 233 / 0.2);
      border-radius: 0.25rem;
      background: rgb(8 47 73 / 0.4);
      font-family: var(--font-ui);
      font-size: 0.6875rem;
      text-align: center;
      color: rgb(125 211 252 / 0.9);
    }
  `,
})
export class IslandHoverCardComponent {
  readonly section = input.required<Section>();
  readonly emoji = input.required<string>();
  readonly biomeLabel = input.required<string>();
  readonly complete = input(false);
  readonly visited = input(0);
  readonly total = input(0);
  readonly x = input(0);
  readonly y = input(0);
  readonly above = input(true);
}
