import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericSectionCard,
} from '@2026-p4-fe/ui';

import { AppDateTimePipe } from '../../../../core/format';
import { errorStatus } from '../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../core/i18n';
import type { CreditAmount } from '../../data-access/ai-credit.models';
import { formatCreditDecimal } from '../../data-access/ai-credit-format';
import type { StudentCreditPosition } from '../../data-access/credit-economy-v2.models';
import {
  creditEconomyLabelKey,
  creditProvenanceGroups,
  creditPurchaseState,
  studentCreditView,
  type CreditPurchaseState,
} from '../../data-access/credit-economy-presentation';
import { CreditAmountComponent } from '../credit-amount/credit-amount.component';

type BadgeTone = 'success' | 'gold' | 'neutral';

const PURCHASE_TONES: Record<CreditPurchaseState, BadgeTone> = {
  DELIVERED: 'success',
  WITHDRAWN: 'gold',
  CLOSED: 'neutral',
  UNKNOWN: 'neutral',
};

/**
 * Whether a failed V2 student read is worth reading again. 404 means the economy is not enabled
 * for the course and 401/403 that it is not readable here: polling would not change either.
 */
export function canRefreshCreditEconomy(error: unknown): boolean {
  return ![401, 403, 404].includes(errorStatus(error));
}

/** One delivered market purchase as the service sent it; nothing is recomputed. */
export interface StudentPurchaseRow {
  readonly orderId: string;
  readonly stateKey: string;
  readonly tone: BadgeTone;
  readonly delivered: string;
  readonly withdrawn: string;
  readonly remaining: string;
}

/**
 * The credit economy V2 of one student: spendable and accounting balances, their breakdown by
 * funding origin and acquisition, and delivered market purchases. It is shown only in MANAGED;
 * in TRACKING, with an unknown mode or while loading it renders nothing, so the V1 screen keeps
 * its meaning. A failed read never hides the V1 screen: it is told in a compact notice.
 */
@Component({
  selector: 'app-student-credit-economy',
  imports: [
    RouterLink,
    TPipe,
    AppDateTimePipe,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericSectionCard,
    CreditAmountComponent,
  ],
  templateUrl: './student-credit-economy.component.html',
  styleUrl: './student-credit-economy.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentCreditEconomyComponent {
  private readonly i18n = inject(I18nPort);

  readonly position = input<StudentCreditPosition | undefined>();
  readonly error = input<unknown>();
  /** Market destination of the purchases, only for the student; the teacher view has no link. */
  readonly marketLink = input<readonly string[] | null>(null);
  readonly description = input.required<string>();
  readonly retry = output<void>();

  readonly view = computed(() => studentCreditView(this.position()));
  readonly managed = computed(() => {
    const view = this.view();
    return view.view === 'MANAGED' ? view : null;
  });
  readonly groups = computed(() => creditProvenanceGroups(this.position()?.breakdown));
  readonly purchases = computed<StudentPurchaseRow[]>(() =>
    (this.position()?.purchases ?? []).map(purchase => {
      const state = creditPurchaseState(purchase);
      return {
        orderId: purchase.orderId,
        stateKey: `aiCredits.economy.student.purchaseState.${state}`,
        tone: PURCHASE_TONES[state],
        delivered: purchase.delivered,
        withdrawn: purchase.withdrawn,
        remaining: purchase.remaining,
      };
    }),
  );
  readonly reasonKey = computed(() => {
    const reason = this.managed()?.restrictionReason;
    return reason ? creditEconomyLabelKey('reason', reason) : null;
  });
  /**
   * 404 means the V2 economy is not enabled for this course and 401/403 that it is not readable
   * here: both are told once, without retry. Anything else may pass, so it can be read again.
   */
  readonly failure = computed<'unavailable' | 'failed' | null>(() => {
    const error = this.error();
    if (!error) return null;
    return canRefreshCreditEconomy(error) ? 'failed' : 'unavailable';
  });

  amount(value: string | null): CreditAmount | null {
    return value === null ? null : { credits: value, exactCredits: value };
  }

  credits(value: string): string {
    return formatCreditDecimal(value, this.i18n.locale());
  }
}
