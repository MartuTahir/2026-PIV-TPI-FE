import { Component, computed, inject, input } from '@angular/core';

import { GenericIcon } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import { PixelGrid, PixelIconComponent } from '../pixel-icon/pixel-icon.component';

/**
 * Pixel-art heart (pixel-art-arcade-icons skill, `heart_full`/`heart_empty`), 9x9 grid,
 * used as-is — only the empty state changes color, not shape. `1` = outline, `2` = fill,
 * `3` = shine highlight, `0` = transparent.
 */
const HEART_GRID: PixelGrid = [
  [0, 1, 1, 0, 0, 0, 1, 1, 0],
  [1, 3, 3, 1, 0, 1, 2, 2, 1],
  [1, 3, 2, 2, 1, 2, 2, 2, 1],
  [1, 2, 2, 2, 2, 2, 2, 2, 1],
  [1, 2, 2, 2, 2, 2, 2, 2, 1],
  [0, 1, 2, 2, 2, 2, 2, 1, 0],
  [0, 0, 1, 2, 2, 2, 1, 0, 0],
  [0, 0, 0, 1, 2, 1, 0, 0, 0],
  [0, 0, 0, 0, 1, 0, 0, 0, 0],
];

// Real project palette (frontend/src/styles.css daisyUI themes), not the arcade reference
// palette — resolved as CSS vars at paint time, so the heart re-themes on its own.
const FULL_COLORS: Record<number, string> = {
  1: 'var(--color-neutral)',
  2: 'var(--color-error)',
  3: 'var(--color-base-content)',
};
const EMPTY_COLORS: Record<number, string> = {
  1: 'var(--color-neutral)',
  2: 'var(--color-base-300)',
  3: 'var(--color-base-200)',
};

/** A heart of the HUD, and whether an open attempt is holding it. */
interface HeartSlot {
  readonly filled: boolean;
  readonly reserved: boolean;
}

/** Lives HUD (pixel-art hearts). Mirrors `ranking-detail`'s `hearts()` logic (PAR-12: max 3). */
@Component({
  selector: 'app-lives',
  imports: [PixelIconComponent, GenericIcon],
  template: `
    <span class="lives" role="img" [attr.aria-label]="label()">
      @for (heart of hearts(); track $index) {
        <span class="slot">
          <app-pixel-icon
            [grid]="heartGrid"
            [colors]="heart.filled ? fullColors : emptyColors"
            [size]="size()"
            [class.heart-on]="heart.filled"
            [class.heart-off]="!heart.filled"
            [style.animation-delay.ms]="heart.filled ? $index * 130 : null"
          />
          @if (heart.reserved) {
            <!-- La vida es del alumno pero está retenida por un intento abierto: el candado lo dice
                 sin depender del color. -->
            <generic-icon class="lock" name="lock" [size]="lockSize()" />
          }
        </span>
      }
    </span>
  `,
  styleUrl: './lives.component.css',
})
export class LivesComponent {
  private readonly i18n = inject(I18nPort);

  readonly current = input.required<number>();
  readonly max = input.required<number>();
  /** Lives held by open attempts, drawn with a lock on top of the heart. */
  readonly reserved = input(0);
  readonly size = input(14);

  protected readonly heartGrid = HEART_GRID;
  protected readonly fullColors = FULL_COLORS;
  protected readonly emptyColors = EMPTY_COLORS;

  protected readonly hearts = computed<HeartSlot[]>(() => {
    const total = this.max();
    const filled = Math.max(0, Math.min(total, this.current()));
    const reserved = Math.max(0, Math.min(filled, this.reserved()));
    // The locked ones are the last filled hearts: the first ones are the lives still in play.
    const firstReserved = filled - reserved;
    return Array.from({ length: total }, (_, i) => ({
      filled: i < filled,
      reserved: i >= firstReserved && i < filled,
    }));
  });

  /** The lock is a badge: big enough to read at the heart's size, never bigger than it. */
  protected readonly lockSize = computed(() => Math.max(8, Math.round(this.size() * 0.6)));

  protected readonly label = computed(() => {
    const filled = Math.max(0, Math.min(this.max(), this.current()));
    const reserved = Math.max(0, Math.min(filled, this.reserved()));
    this.i18n.lang();
    const lives = this.i18n.t('roadmapShell.lives', { filled, max: this.max() });
    return reserved > 0
      ? `${lives} · ${this.i18n.t('roadmapShell.livesReserved', { reserved })}`
      : lives;
  });
}
