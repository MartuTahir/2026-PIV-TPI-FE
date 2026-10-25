import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge, GenericCallout } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { statusView } from '../../../../core/ui/status/status-tone';
import { CreditAvailability } from '../../data-access/ai-credit.models';

@Component({
  selector: 'app-credit-availability',
  imports: [GenericBadge, GenericCallout, TPipe],
  templateUrl: './credit-availability.component.html',
  styleUrl: './credit-availability.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreditAvailabilityComponent {
  readonly availability = input.required<CreditAvailability>();
  /** The status already explains when initialization blocks access; a page may omit this line. */
  readonly showInitialization = input(true);
  readonly view = computed(() =>
    statusView(
      this.availability().status === 'INSUFFICIENT_BUDGET'
        ? 'failed'
        : this.availability().status === 'NOT_ENFORCED'
          ? 'idle'
          : this.availability().status === 'CHECK_ON_REQUEST'
            ? 'running'
            : 'attention',
    ),
  );
}
