import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

/**
 * Shared `generic-select` with the arcade accents of the offer form.
 * Presentational component: forwards every input and the value change as-is.
 *
 * The kit's select already shares the look of `generic-input` (label, font, padding, error), so
 * only the neon accents are added here: re-skinning more would make it differ from its neighbours.
 */
@Component({
  selector: 'app-arcade-select',
  imports: [GenericSelect],
  template: `
    <generic-select
      [label]="label()"
      [placeholder]="placeholder()"
      [options]="options()"
      [value]="value()"
      [error]="error()"
      [disabled]="disabled()"
      (valueChange)="valueChange.emit($event)"
    />
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }

    /* The kit draws its own chevron: tint it instead of painting a second one. */
    generic-select ::ng-deep .chevron {
      border-color: var(--accent-secondary);
    }

    generic-select ::ng-deep .control:hover:not(:disabled) {
      border-color: var(--accent-secondary);
      box-shadow: 0 0 8px color-mix(in srgb, var(--accent-secondary) 20%, transparent);
    }

    generic-select ::ng-deep .control:focus {
      box-shadow:
        0 0 0 1px var(--focus-glow),
        0 0 12px color-mix(in srgb, var(--accent-secondary) 30%, transparent);
      /* Transparent, so it still shows as a ring in forced-colors (high contrast) mode. */
      outline: 2px solid transparent;
      outline-offset: 2px;
    }

    generic-select ::ng-deep .control option {
      background-color: var(--bg-surface);
      color: var(--text-primary);
    }

    generic-select ::ng-deep .control:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArcadeSelectComponent {
  readonly label = input('');
  readonly placeholder = input('');
  readonly options = input<GenericSelectOption[]>([]);
  readonly value = input('');
  readonly error = input('');
  readonly disabled = input(false);
  readonly valueChange = output<string>();
}
