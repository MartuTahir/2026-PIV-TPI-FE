import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSkeleton,
  GenericStat,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { userErrorMessage } from '../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import {
  creditLabelKey,
  formatCreditDecimal,
  hasCreditValue,
} from '../../../../shared/ai-credits/data-access/ai-credit-format';
import type {
  CreditAmount,
  CreditHistoryView,
} from '../../../../shared/ai-credits/data-access/ai-credit.models';
import { CreditAmountComponent } from '../../../../shared/ai-credits/ui/credit-amount/credit-amount.component';
import { CreditAvailabilityComponent } from '../../../../shared/ai-credits/ui/credit-availability/credit-availability.component';
import { CourseTabHeaderComponent } from '../../../../shared/ui/course-tab-header/course-tab-header.component';
import {
  canRetryCourseCredits,
  createCourseCreditContext,
  refreshCourseCreditsAutomatically,
} from '../../data-access/course-ai-credit-context';
import { CourseAiCreditsService } from '../../data-access/course-ai-credits.service';
import {
  MyAiCreditHistoryStore,
  myCreditKindKey,
} from '../../data-access/my-ai-credit-history.store';
import { COURSES_HELP_TOPICS } from '../../help-topics';

/**
 * "Mis créditos de IA": what the student can still use of their AI assistance budget in the
 * course, what they received and what they used, and below, their movements and reservations.
 * Only credits: the student's answers have no USD, and tokens stay out of this screen.
 */
@Component({
  selector: 'app-my-ai-credits-page',
  imports: [
    DatePipe,
    TPipe,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSkeleton,
    GenericStat,
    GenericTabs,
    ErrorStateComponent,
    HelpHintComponent,
    CreditAmountComponent,
    CreditAvailabilityComponent,
    CourseTabHeaderComponent,
  ],
  providers: [MyAiCreditHistoryStore],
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

  readonly history = inject(MyAiCreditHistoryStore);
  readonly view = signal<CreditHistoryView>('MOVEMENTS');
  readonly views = computed(() => {
    this.i18n.lang();
    return [
      { id: 'MOVEMENTS', label: this.i18n.t('myAiCredits.history.movements') },
      { id: 'RESERVATIONS', label: this.i18n.t('myAiCredits.history.reservations') },
    ];
  });
  /** False while the page on display still belongs to another course or view. */
  readonly historyCurrent = computed(() => {
    const query = this.history.query();
    return query?.cohortId === this.context.cohortId() && query?.view === this.view();
  });
  readonly kindKey = myCreditKindKey;
  readonly stateKey = (state: string | null): string => creditLabelKey('reservationStates', state);

  constructor() {
    refreshCourseCreditsAutomatically(() => {
      if (!this.summary.isLoading() && canRetryCourseCredits(this.summary.error()))
        this.summary.reload();
    });
    effect(() => {
      const cohortId = this.context.cohortId();
      this.history.setQuery(cohortId ? { cohortId, view: this.view() } : undefined);
    });
  }

  setView(id: string): void {
    if (id === 'MOVEMENTS' || id === 'RESERVATIONS') this.view.set(id);
  }

  credits(amount: CreditAmount): string {
    return formatCreditDecimal(amount.credits, this.i18n.locale());
  }
}
