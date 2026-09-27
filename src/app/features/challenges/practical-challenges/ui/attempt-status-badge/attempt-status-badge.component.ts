import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import {
  ATTEMPT_STATUS_LABELS,
  AttemptStatus,
} from '../../data-access/practical-challenges.models';

/**
 * Presentational badge that renders the status of a practical attempt.
 */
@Component({
  selector: 'app-attempt-status-badge',
  imports: [GenericBadge],
  template: `
    <generic-badge [tone]="badgeTone()" appearance="outline" size="sm">
      {{ label() }}
    </generic-badge>
  `,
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
   * Institutional badge tone for the attempt status.
   */
  readonly badgeTone = computed<'green' | 'neutral'>(() =>
    this.status() === AttemptStatus.Submitted ? 'green' : 'neutral',
  );
}
