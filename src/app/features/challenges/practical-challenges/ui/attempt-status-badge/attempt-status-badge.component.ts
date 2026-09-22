import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  ATTEMPT_STATUS_LABELS,
  AttemptStatus,
} from '../../data-access/practical-challenges.models';

/**
 * Presentational badge that renders the status of a practical attempt.
 */
@Component({
  selector: 'app-attempt-status-badge',
  template: `
    <span class="status-badge" [class.status-badge--submitted]="isSubmitted()">
      {{ label() }}
    </span>
  `,
  styles: [
    `
      :host {
        display: inline-block;
      }

      .status-badge {
        display: inline-flex;
        align-items: center;
        padding: 0.125rem 0.625rem;
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md, 0.375rem);
        background: var(--tpi-surface, #ffffff);
        color: var(--tpi-text-secondary, #4b5563);
        font-size: 0.75rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.02em;
      }

      .status-badge--submitted {
        border-color: var(--tpi-success, #16a34a);
        color: var(--tpi-success, #16a34a);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptStatusBadgeComponent {
  /**
   * Status of the attempt being presented.
   */
  readonly status = input.required<AttemptStatus>();

  /**
   * Human-readable label for the status.
   */
  readonly label = computed(() => ATTEMPT_STATUS_LABELS[this.status()] ?? this.status());

  /**
   * Whether the attempt has already been submitted.
   */
  readonly isSubmitted = computed(() => this.status() === AttemptStatus.Submitted);
}
