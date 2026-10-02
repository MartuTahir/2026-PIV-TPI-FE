import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Presentational stat card of the KPI dashboard: a label, a value and an
 * optional hint. Pure visual, no business logic.
 */
@Component({
  selector: 'app-kpi-stat-card',
  standalone: true,
  imports: [],
  template: `
    <div class="kpi-stat-card">
      <span class="kpi-label">{{ label() }}</span>
      <span class="kpi-value">{{ value() }}</span>
      @if (hint()) {
        <span class="kpi-hint">{{ hint() }}</span>
      }
    </div>
  `,
  styles: `
    .kpi-stat-card {
      display: grid;
      gap: 0.25rem;
      padding: 1rem;
      border: 1px solid var(--tpi-border, #e5e7eb);
      border-radius: var(--tpi-radius-md, 0.375rem);
      background: var(--tpi-surface, #fff);
    }

    .kpi-label {
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--tpi-text-secondary, #4b5563);
    }

    .kpi-value {
      font-size: 1.5rem;
      font-weight: 700;
    }

    .kpi-hint {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary, #4b5563);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KpiStatCardComponent {
  /** Label of the metric. */
  readonly label = input.required<string>();

  /** Formatted value of the metric. */
  readonly value = input.required<string>();

  /** Optional clarification shown under the value. */
  readonly hint = input('');
}
