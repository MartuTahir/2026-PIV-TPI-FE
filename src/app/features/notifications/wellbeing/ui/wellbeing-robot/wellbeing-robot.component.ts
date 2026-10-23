import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Decorative robot of the wellbeing hero. It is hidden from assistive technologies. */
@Component({
  selector: 'app-wellbeing-robot',
  standalone: true,
  template: `
    <svg class="robot" viewBox="0 0 180 180" aria-hidden="true" focusable="false">
      <ellipse class="robot__shadow" cx="90" cy="166" rx="42" ry="8" />
      <circle class="robot__halo" cx="90" cy="82" r="66" />

      <line class="robot__antenna" x1="90" y1="14" x2="90" y2="34" />
      <circle class="robot__antenna-tip" cx="90" cy="12" r="7" />

      <rect class="robot__shell" x="38" y="38" width="104" height="72" rx="30" />
      <rect class="robot__screen" x="50" y="50" width="80" height="48" rx="22" />

      <circle class="robot__eye" cx="74" cy="70" r="6" />
      <circle class="robot__eye" cx="106" cy="70" r="6" />
      <path class="robot__smile" d="M73 84 Q90 95 107 84" />

      <rect class="robot__body" x="58" y="112" width="64" height="42" rx="16" />
      <path class="robot__bolt" d="M90 120 L82 138 L89 138 L85 150 L101 130 L93 130 L99 120 Z" />

      <rect class="robot__base" x="46" y="148" width="88" height="10" rx="5" />
    </svg>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .robot {
      width: min(11rem, 42vw);
      height: auto;
      filter: drop-shadow(0 18px 24px color-mix(in srgb, var(--tpi-primary) 18%, transparent));
    }

    .robot__shadow {
      fill: color-mix(in srgb, var(--tpi-text) 10%, transparent);
    }

    .robot__halo {
      fill: color-mix(in srgb, var(--tpi-primary) 8%, transparent);
    }

    .robot__antenna {
      stroke: var(--tpi-primary);
      stroke-width: 4;
      stroke-linecap: round;
    }

    .robot__antenna-tip {
      fill: var(--tpi-primary);
      filter: drop-shadow(0 0 8px color-mix(in srgb, var(--tpi-primary) 70%, transparent));
    }

    .robot__shell,
    .robot__body,
    .robot__base {
      fill: var(--tpi-surface);
      stroke: var(--tpi-border);
      stroke-width: 3;
    }

    .robot__screen {
      fill: color-mix(in srgb, var(--tpi-primary) 14%, var(--tpi-surface));
      stroke: var(--tpi-primary);
      stroke-width: 3;
    }

    .robot__eye {
      fill: var(--tpi-primary);
    }

    .robot__smile {
      fill: none;
      stroke: var(--tpi-primary);
      stroke-width: 3;
      stroke-linecap: round;
    }

    .robot__bolt {
      fill: var(--tpi-primary);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WellbeingRobotComponent {}
