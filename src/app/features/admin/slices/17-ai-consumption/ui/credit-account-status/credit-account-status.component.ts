import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge, GenericCallout } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';
import { statusView } from '../../../../../../core/ui/status/status-tone';
import { availabilityStatusTone } from '../../../../../../shared/ai-credits/data-access/ai-credit-format';
import type { CreditAvailability } from '../../../../../../shared/ai-credits/data-access/ai-credit.models';

/**
 * Availability of one student account, written for the admin: the status, what it means, whether
 * the account was initialized and the budget mode, in one place. The tone is the shared one of the
 * credit screens, so only a real block reads as failed. The student's own wording ("your account",
 * "ask your teachers") lives in the shared component and is not used here.
 */
@Component({
  selector: 'app-credit-account-status',
  imports: [GenericBadge, GenericCallout, TPipe],
  templateUrl: './credit-account-status.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreditAccountStatusComponent {
  /** Availability as the service answered it. */
  readonly availability = input.required<CreditAvailability>();

  protected readonly view = computed(() =>
    statusView(availabilityStatusTone(this.availability().status)),
  );
}
