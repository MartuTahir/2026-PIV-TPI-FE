import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/** One subtab of the active editor category. */
export interface HudSubtab {
  readonly key: string;
  readonly labelKey: string;
}

/** One color swatch of the active palette. */
export interface HudSwatch {
  readonly hex: string;
  readonly key: string;
  readonly val: string;
}

/** Color palette of the active subtab, when it admits colors. */
export interface HudPalette {
  readonly prop: string;
  readonly current: string;
  readonly swatches: readonly HudSwatch[];
}

/** Subtab chips and color swatches of the avatar editor tray. Only presentation. */
@Component({
  selector: 'app-hud-tray-head',
  standalone: true,
  imports: [GenericButtonStyle, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="hud-tray-head">
      <div class="hud-subtabs" role="group" [attr.aria-label]="groupLabel()">
        @for (sub of subtabs(); track sub.key) {
          <button
            genericButton
            variant="quiet"
            type="button"
            class="hud-chip"
            [class.is-active]="current() === sub.key"
            [attr.aria-pressed]="current() === sub.key"
            (click)="subtabSelected.emit(sub.key)"
          >
            {{ sub.labelKey | t }}
          </button>
        }
      </div>

      @if (palette(); as pal) {
        <div class="hud-swatches">
          @for (swatch of pal.swatches; track swatch.val) {
            <button
              genericButton
              variant="quiet"
              type="button"
              class="hud-swatch"
              [class.is-active]="pal.current.toLowerCase() === swatch.val.toLowerCase()"
              [attr.aria-pressed]="pal.current.toLowerCase() === swatch.val.toLowerCase()"
              [style.background]="swatch.hex"
              [title]="swatch.key | t"
              [attr.aria-label]="swatch.key | t"
              (click)="colorPicked.emit({ prop: pal.prop, val: swatch.val })"
            ></button>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .hud-tray-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      flex-wrap: wrap;
      border-bottom: 1px solid var(--hud-border-subtle);
      padding-bottom: 0.5rem;
    }
    .hud-subtabs {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
    button.hud-chip {
      height: auto;
      min-height: 2rem;
      padding: 0.35rem 0.85rem;
      border-radius: 999px;
      border: 1px solid var(--hud-border-subtle);
      background: var(--hud-chip-bg);
      color: var(--hud-text-muted);
      font-size: var(--fs-micro);
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s;
    }
    button.hud-chip:hover {
      background: var(--hud-glass-hover-alt);
      color: var(--hud-text-bright);
    }
    button.hud-chip.is-active {
      background: var(--hud-accent-bg);
      border-color: var(--hud-accent);
      color: var(--hud-accent-light);
      box-shadow: 0 0 10px var(--hud-accent-icon-bg);
    }
    .hud-swatches {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
    button.hud-swatch {
      width: 1.5rem;
      height: 1.5rem;
      min-width: 1.5rem;
      border-radius: 50%;
      border: 2px solid var(--hud-border-swatch);
      box-shadow: var(--hud-shadow-swatch);
      cursor: pointer;
      transition: all 0.15s;
      padding: 0;
    }
    button.hud-swatch:hover {
      transform: scale(1.18);
      border-color: var(--hud-text-bright);
    }
    button.hud-swatch.is-active {
      transform: scale(1.22);
      border-color: var(--hud-accent);
      box-shadow: 0 0 10px var(--hud-accent);
    }
    button.hud-chip:focus-visible,
    button.hud-swatch:focus-visible {
      outline: 2px solid var(--tpi-warning);
      outline-offset: 2px;
    }
  `,
})
export class HudTrayHeadComponent {
  /** Subtabs of the active category. */
  readonly subtabs = input.required<readonly HudSubtab[]>();

  /** Key of the active subtab. */
  readonly current = input.required<string>();

  /** Accessible label of the subtab group. */
  readonly groupLabel = input.required<string>();

  /** Color palette of the active subtab, when it admits colors. */
  readonly palette = input<HudPalette | null>(null);

  /** Emits the picked subtab key. */
  readonly subtabSelected = output<string>();

  /** Emits the picked color with its config property. */
  readonly colorPicked = output<{ prop: string; val: string }>();
}
