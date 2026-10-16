import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/** One editor category tab of the avatar HUD rail. */
export interface HudRailCategory {
  readonly id: string;
  readonly icon: string;
  readonly labelKey: string;
  readonly hintKey: string;
}

/** Vertical category rail of the avatar editor HUD. Only presentation. */
@Component({
  selector: 'app-hud-category-rail',
  standalone: true,
  imports: [GenericButtonStyle, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="hud-rail" [attr.aria-label]="ariaLabel()">
      @for (cat of categories(); track cat.id) {
        <button
          genericButton
          variant="quiet"
          type="button"
          class="hud-rail-tab"
          [class.is-active]="current() === cat.id"
          [attr.aria-pressed]="current() === cat.id"
          [title]="cat.hintKey | t"
          (click)="selected.emit(cat.id)"
        >
          <span class="hud-tab-icon" aria-hidden="true">{{ cat.icon }}</span>
          <span class="hud-tab-label">{{ cat.labelKey | t }}</span>
        </button>
      }
    </nav>
  `,
  styles: `
    .hud-rail {
      position: absolute;
      top: 5.5rem;
      left: 1.25rem;
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
      background: transparent;
      border: none;
      padding: 0;
      z-index: 10;
      pointer-events: auto;
    }
    button.hud-rail-tab {
      display: flex;
      flex-direction: row;
      align-items: center;
      justify-content: flex-start;
      height: auto;
      min-height: 2.85rem;
      gap: 0.75rem;
      padding: 0.45rem 1.1rem 0.45rem 0.65rem;
      background: var(--hud-glass-alt);
      border: 1px solid var(--hud-border);
      border-radius: 999px;
      color: var(--hud-text-secondary);
      font-family: var(--font-arcade, var(--tpi-font-family));
      font-size: var(--fs-small);
      font-weight: 700;
      letter-spacing: 0.02em;
      backdrop-filter: blur(14px);
      box-shadow: var(--hud-shadow-sm);
      cursor: pointer;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }
    button.hud-rail-tab .hud-tab-icon {
      width: 2rem;
      height: 2rem;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      background: var(--hud-border-subtle);
      font-size: var(--fs-body);
      line-height: 1;
      transition: transform 0.2s;
    }
    button.hud-rail-tab:hover {
      background: var(--hud-glass-hover);
      color: var(--hud-accent-light);
      border-color: var(--hud-accent-border);
      transform: translateX(4px);
    }
    button.hud-rail-tab:hover .hud-tab-icon {
      transform: scale(1.15);
    }
    button.hud-rail-tab.is-active {
      background: var(--hud-active-tab-gradient);
      color: var(--hud-accent);
      border: 2px solid var(--hud-accent);
      box-shadow: 0 0 16px var(--hud-accent-glow);
      transform: translateX(8px);
    }
    button.hud-rail-tab.is-active .hud-tab-icon {
      background: var(--hud-accent-icon-bg);
      box-shadow: 0 0 10px var(--hud-accent-glow);
    }
    button.hud-rail-tab:focus-visible {
      outline: 2px solid var(--tpi-warning);
      outline-offset: 2px;
    }
    @media (max-width: 768px) {
      .hud-rail {
        top: 4.5rem;
        left: 0.5rem;
        gap: 0.4rem;
      }
      button.hud-rail-tab {
        padding: 0.45rem 0.7rem;
      }
      button.hud-rail-tab .hud-tab-label {
        display: none;
      }
    }
  `,
})
export class HudCategoryRailComponent {
  /** Categories to render. */
  readonly categories = input.required<readonly HudRailCategory[]>();

  /** Id of the active category. */
  readonly current = input.required<string>();

  /** Accessible label of the navigation. */
  readonly ariaLabel = input.required<string>();

  /** Emits the picked category id. */
  readonly selected = output<string>();
}
