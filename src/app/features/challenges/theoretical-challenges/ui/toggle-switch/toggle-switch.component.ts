import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

/**
 * An on/off switch with a sliding knob (HU74): a native button with `role="switch"`, so Space and
 * Enter flip it and a screen reader announces its name and state. The label is the accessible name
 * (the text is not drawn: the caller shows it, or not, around the switch). Reusable and
 * knows nothing about the arcade.
 */
@Component({
  selector: 'app-toggle-switch',
  host: { '[class.on]': 'checked()' },
  template: `
    <button
      type="button"
      class="switch"
      role="switch"
      [attr.aria-checked]="checked()"
      [attr.aria-label]="label()"
      [disabled]="disabled()"
      (click)="checked.set(!checked())"
    >
      <span class="knob" aria-hidden="true"></span>
    </button>
    @if (visibleLabel()) {
      <span class="text" aria-hidden="true">{{ label() }}</span>
    }
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        align-items: center;
        gap: 0.6rem;
      }

      .switch {
        position: relative;
        flex: none;
        inline-size: 3rem;
        block-size: 1.7rem;
        padding: 0;
        border: 2px solid var(--tpi-border);
        border-radius: 999px;
        background: var(--tpi-surface-alt);
        cursor: pointer;
        transition:
          background-color 0.25s ease,
          border-color 0.25s ease;
      }

      .switch:focus-visible {
        outline: 3px solid var(--tpi-focus-ring, var(--tpi-text));
        outline-offset: 2px;
      }

      .switch:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }

      .knob {
        position: absolute;
        inset-block-start: 50%;
        inset-inline-start: 0.15rem;
        inline-size: 1.15rem;
        block-size: 1.15rem;
        border-radius: 50%;
        background: var(--tpi-text);
        translate: 0 -50%;
        transition:
          translate 0.25s cubic-bezier(0.34, 1.4, 0.64, 1),
          background-color 0.25s ease;
      }

      /* On is green, as a light switch is; the knob goes to the other end. */
      .switch[aria-checked='true'] {
        background: var(--tpi-success);
        border-color: var(--tpi-success);
      }

      .switch[aria-checked='true'] .knob {
        background: var(--tpi-surface, #fff);
        translate: 1.35rem -50%;
      }

      .text {
        color: var(--tpi-text);
        font-size: 0.9rem;
      }

      @media (prefers-reduced-motion: reduce) {
        .switch,
        .knob {
          transition: none;
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToggleSwitchComponent {
  /** The accessible name of the switch (translated by the caller). */
  readonly label = input.required<string>();

  /** Whether the label also shows next to the switch. */
  readonly visibleLabel = input(true);

  /** Whether the switch cannot be flipped. */
  readonly disabled = input(false);

  /** Whether the switch is on; two-way. */
  readonly checked = model(false);
}
