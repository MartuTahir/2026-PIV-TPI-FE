import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { GenericSkeleton, GenericStat } from '@2026-p4-fe/ui';

import { userErrorMessage } from '../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import {
  formatCreditDecimal,
  hasCreditValue,
} from '../../../../shared/ai-credits/data-access/ai-credit-format';
import type { CreditAmount } from '../../../../shared/ai-credits/data-access/ai-credit.models';
import { CreditAvailabilityComponent } from '../../../../shared/ai-credits/ui/credit-availability/credit-availability.component';
import { CourseTabHeaderComponent } from '../../../../shared/ui/course-tab-header/course-tab-header.component';
import {
  canRetryCourseCredits,
  createCourseCreditContext,
  refreshCourseCreditsAutomatically,
} from '../../data-access/course-ai-credit-context';
import { CourseAiCreditsService } from '../../data-access/course-ai-credits.service';
import { COURSES_HELP_TOPICS } from '../../help-topics';

/**
 * "Mis créditos de IA": what the student can still use of their AI assistance budget in the
 * course, what they received and what they used. Only credits: the student's answer has no USD,
 * and reserved credits, tokens and the history stay out of this basic screen.
 */
@Component({
  selector: 'app-my-ai-credits-page',
  imports: [
    DatePipe,
    TPipe,
    GenericSkeleton,
    GenericStat,
    ErrorStateComponent,
    HelpHintComponent,
    CreditAvailabilityComponent,
    CourseTabHeaderComponent,
  ],
  templateUrl: './my-ai-credits-page.component.html',
  styleUrl: './my-ai-credits-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyAiCreditsPageComponent {
  readonly i18n = inject(I18nPort);
  protected readonly help = COURSES_HELP_TOPICS;
  private readonly context = createCourseCreditContext();
  readonly summary = inject(CourseAiCreditsService).myCreditsResource(
    () => this.context.cohortId() ?? undefined,
  );
  readonly data = computed(() => (this.summary.hasValue() ? this.summary.value() : undefined));
  readonly errorMessage = (error: unknown): string => userErrorMessage(error, this.i18n);
  readonly canRetry = canRetryCourseCredits;

  /**
   * A course that does not limit by credits and an account never opened has nothing to count: its
   * zeros would only suggest the student cannot use AI, so the notice stands alone.
   */
  readonly showBalance = computed(() => {
    const availability = this.data()?.availability;
    return (
      !!availability &&
      !(availability.status === 'NOT_ENFORCED' && availability.initializationStatus !== 'READY')
    );
  });
  /** "Checked on each request" is a technical detail; every other status is worth a notice. */
  readonly showAvailability = computed(
    () => !!this.data() && this.data()?.availability.status !== 'CHECK_ON_REQUEST',
  );
  readonly debt = computed(() => {
    const debt = this.data()?.balance.debt;
    return debt && hasCreditValue(debt.exactCredits) ? this.credits(debt) : null;
  });

  constructor() {
    refreshCourseCreditsAutomatically(() => {
      if (!this.summary.isLoading() && canRetryCourseCredits(this.summary.error()))
        this.summary.reload();
    });
  }

  credits(amount: CreditAmount): string {
    return formatCreditDecimal(amount.credits, this.i18n.locale());
  }
}
