import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * A green tick that draws itself: a circle first, then the check. It marks something that was
 * sent (an answer on a machine, the whole delivery). Under `prefers-reduced-motion` it is
 * drawn at once, with no animation. Purely decorative: whoever uses it says the same in text.
 */
@Component({
  selector: 'app-sent-check',
  template: `
    <svg
      class="check"
      viewBox="0 0 52 52"
      aria-hidden="true"
      focusable="false"
      [style.width]="size()"
      [style.height]="size()"
    >
      <circle class="ring" cx="26" cy="26" r="23" />
      <path class="tick" d="M15 27 L23 35 L38 18" />
    </svg>
  `,
  styles: [
    `
      :host {
        display: inline-flex;
      }

      .check {
        display: block;
        fill: none;
        stroke: var(--tpi-success, #16a34a);
        stroke-width: 4;
        stroke-linecap: round;
        stroke-linejoin: round;
      }

      .ring {
        stroke-dasharray: 145;
        stroke-dashoffset: 0;
      }

      .tick {
        stroke-dasharray: 40;
        stroke-dashoffset: 0;
      }

      @media (prefers-reduced-motion: no-preference) {
        .ring {
          animation: draw-ring 0.45s ease-out both;
        }

        .tick {
          animation: draw-tick 0.3s ease-out 0.4s both;
        }

        .check {
          animation: pop 0.25s ease-out 0.7s both;
        }
      }

      @keyframes draw-ring {
        from {
          stroke-dashoffset: 145;
        }
      }

      @keyframes draw-tick {
        from {
          stroke-dashoffset: 40;
        }
      }

      @keyframes pop {
        50% {
          transform: scale(1.12);
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SentCheckComponent {
  /** The width and height of the tick, as a CSS length. */
  readonly size = input('3rem');
}
