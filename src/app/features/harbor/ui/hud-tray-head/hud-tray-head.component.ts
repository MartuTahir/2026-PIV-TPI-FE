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
  styleUrl: './hud-tray-head.component.css',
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
