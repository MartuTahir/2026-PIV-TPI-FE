import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

/**
 * Shared `generic-select` with the arcade combo box look of the offer form.
 * Presentational component: forwards every input and the value change as-is.
 */
@Component({
  selector: 'app-arcade-select',
  standalone: true,
  imports: [GenericSelect],
  template: `
    <generic-select
      [label]="label()"
      [placeholder]="placeholder()"
      [options]="options()"
      [value]="value()"
      [error]="error()"
      (valueChange)="valueChange.emit($event)"
    />
  `,
  styles: `
    :host,
    generic-select {
      display: block;
      width: 100%;
    }

    generic-select ::ng-deep label,
    generic-select ::ng-deep .label {
      display: block;
      margin-bottom: 0.35rem;
      font-family: var(--font-arcade), sans-serif;
      font-size: 0.82rem;
      font-weight: 600;
      letter-spacing: 0.04em;
      color: var(--text-primary);
    }

    generic-select ::ng-deep select {
      width: 100%;
      height: 2.75rem;
      padding: 0.55rem 2.5rem 0.55rem 0.85rem;
      background-color: var(--bg-surface-alt);
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%2300f2fe' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E");
      background-repeat: no-repeat;
      background-position: right 0.85rem center;
      background-size: 1.1rem;
      color: var(--text-primary);
      border: 1px solid var(--border-subtle);
      border-radius: 4px;
      font-family: var(--font-arcade), sans-serif;
      font-size: 0.875rem;
      font-weight: 500;
      line-height: 1.5;
      cursor: pointer;
      appearance: none;
      transition:
        border-color 0.2s ease,
        box-shadow 0.2s ease,
        background-color 0.2s ease;
    }

    generic-select ::ng-deep select:hover:not(:disabled) {
      border-color: var(--accent-secondary);
      background-color: color-mix(in srgb, var(--accent-secondary) 6%, var(--bg-surface-alt));
      box-shadow: 0 0 8px color-mix(in srgb, var(--accent-secondary) 20%, transparent);
    }

    generic-select ::ng-deep select:focus {
      outline: none;
      border-color: var(--accent-secondary);
      background-color: color-mix(in srgb, var(--accent-secondary) 10%, var(--bg-surface-alt));
      box-shadow:
        0 0 0 2px color-mix(in srgb, var(--accent-secondary) 25%, transparent),
        0 0 12px color-mix(in srgb, var(--accent-secondary) 30%, transparent);
    }

    generic-select ::ng-deep select option {
      padding: 0.6rem 0.85rem;
      background-color: var(--bg-surface);
      color: var(--text-primary);
    }

    generic-select ::ng-deep select:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }

    generic-select ::ng-deep .error,
    generic-select ::ng-deep .error-message,
    generic-select ::ng-deep [role='alert'] {
      display: block;
      margin-top: 0.35rem;
      font-family: var(--font-arcade), sans-serif;
      font-size: 0.78rem;
      color: var(--accent-danger);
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
  readonly valueChange = output<string>();
}
