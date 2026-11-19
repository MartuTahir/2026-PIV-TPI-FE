import { RouterLink } from '@angular/router';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericButtonStyle,
  GenericIcon,
  GenericCallout,
  GenericSectionCard,
  GenericEmptyState,
  GenericInput,
  GenericSelect,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { userErrorMessage } from '../../../../core/http/user-error-message';
import { AppDateTimePipe } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import type {
  CourseCreditStudentQuery,
  ProfessorCreditStudent,
} from '../../data-access/course-ai-credit.models';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import type { CreditHistoryView } from '../../../../shared/ai-credits/data-access/ai-credit.models';
import { CreditAvailabilityComponent } from '../../../../shared/ai-credits/ui/credit-availability/credit-availability.component';
import { CreditEconomyV2Service } from '../../../../shared/ai-credits/data-access/credit-economy-v2.service';
import {
  StudentCreditEconomyComponent,
  canRefreshCreditEconomy,
} from '../../../../shared/ai-credits/ui/student-credit-economy/student-credit-economy.component';
import { CourseTabHeaderComponent } from '../../../../shared/ui/course-tab-header/course-tab-header.component';
import {
  canRetryCourseCredits,
  createCourseCreditContext,
  sameCreditQuery,
  COURSE_CREDITS_POLL_MS,
} from '../../data-access/course-ai-credit-context';
import { pollEvery } from '../../../../core/utils/poll-every';
import { CourseAiCreditCursorStore } from '../../data-access/course-ai-credit-cursor.store';
import { CourseAiCreditsService } from '../../data-access/course-ai-credits.service';
import { CourseAiConsumptionService } from '../../data-access/course-ai-consumption.service';
import { getParticipantDisplayName } from '../../data-access/cohort-participant.models';
import { CourseCreditFinancialComponent } from '../../ui/course-credit-financial/course-credit-financial.component';
import { CourseCreditHistoryComponent } from '../../ui/course-credit-history/course-credit-history.component';

@Component({
  selector: 'app-course-student-ai-credits-page',
  imports: [
    AppDateTimePipe,
    RouterLink,
    TPipe,
    GenericButton,
    GenericButtonStyle,
    GenericIcon,
    GenericCallout,
    GenericSectionCard,
    GenericEmptyState,
    GenericInput,
    GenericSelect,
    GenericSkeleton,
    ErrorStateComponent,
    CourseTabHeaderComponent,
    CourseCreditFinancialComponent,
    CourseCreditHistoryComponent,
    CreditAvailabilityComponent,
    StudentCreditEconomyComponent,
  ],
  providers: [CourseAiCreditCursorStore],
  templateUrl: './course-student-ai-credits-page.component.html',
  styleUrl: './course-student-ai-credits-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseStudentAiCreditsPageComponent {
  readonly i18n = inject(I18nPort);
  readonly context = createCourseCreditContext();
  readonly cursor = inject(CourseAiCreditCursorStore);
  private readonly service = inject(CourseAiCreditsService);
  readonly view = signal<CreditHistoryView>('MOVEMENTS');

  /**
   * Credit history only: the AI usage of the student (features, evolution, tokens and cost) is
   * on the Consumption tab of the course, so it is not repeated here.
   */
  readonly activityType = signal<CreditHistoryView>('MOVEMENTS');
  readonly activityOptions = computed(() => [
    { value: 'MOVEMENTS', label: this.i18n.t('courseAiCredits.activity.movements') },
    { value: 'RESERVATIONS', label: this.i18n.t('courseAiCredits.activity.reservations') },
  ]);
  setActivityType(value: string): void {
    if (value !== 'MOVEMENTS' && value !== 'RESERVATIONS') return;
    this.activityType.set(value);
    this.view.set(value);
  }

  readonly roster = inject(CourseAiConsumptionService).studentsRosterResource(
    () => this.context.query()?.cohortId,
  );
  readonly names = computed<Record<string, string>>(() => {
    if (this.roster.error()) return {};
    return Object.fromEntries(
      (this.roster.value()?.students ?? [])
        .map((student): [string, string] => [student.userId, getParticipantDisplayName(student)])
        .filter(([, name]) => name !== '—'),
    );
  });
  readonly errorMessage = (error: unknown): string => userErrorMessage(error, this.i18n);
  readonly canRetry = canRetryCourseCredits;
  private readonly fromControl = viewChild<GenericInput, ElementRef<HTMLElement>>('fromControl', {
    read: ElementRef,
  });
  private readonly toControl = viewChild<GenericInput, ElementRef<HTMLElement>>('toControl', {
    read: ElementRef,
  });
  applyRange(): void {
    if (!this.context.applyRange())
      (this.context.from() ? this.toControl() : this.fromControl())?.nativeElement
        .querySelector('input')
        ?.focus();
  }
  readonly studentQuery = computed(() => {
    const q = this.context.query();
    const studentId = this.context.studentId();
    return q && studentId ? { ...q, studentId } : undefined;
  });
  readonly detail = this.service.studentResource(this.studentQuery);
  /**
   * Credit economy V2 of the student: breakdown by origin and economic states. It only shows in
   * MANAGED and never replaces the V1 figures above; it has no commercial action.
   */
  readonly position = inject(CreditEconomyV2Service).studentPositionResource(() => {
    const query = this.studentQuery();
    return query ? { cohortId: query.cohortId, studentId: query.studentId } : undefined;
  });
  readonly name = computed(
    () =>
      this.names()[this.context.studentId() ?? ''] ??
      this.i18n.t('courseAiCredits.students.unknownName'),
  );
  private readonly retained = signal<
    { query: CourseCreditStudentQuery; data: ProfessorCreditStudent } | undefined
  >(undefined);
  readonly displayed = computed(() => {
    const query = this.studentQuery();
    if (!query || !canRetryCourseCredits(this.detail.error())) return undefined;
    const retained = this.retained();
    return retained && sameCreditQuery(retained.query, query) ? retained.data : undefined;
  });
  readonly historyQuery = computed(() => {
    const q = this.studentQuery();
    return q
      ? {
          subjectId: q.subjectId,
          cohortId: q.cohortId,
          studentId: q.studentId,
          ...this.context.range(),
          view: this.view(),
        }
      : undefined;
  });
  readonly historyCurrent = computed(() => this.cursor.isHistoryQuery(this.historyQuery()));
  constructor() {
    effect(() => {
      const query = this.studentQuery();
      if (!query) {
        this.retained.set(undefined);
        return;
      }
      if (this.detail.status() === 'resolved' && this.detail.hasValue()) {
        const data = this.detail.value();
        if (data?.courseCohortId === query.cohortId && data.studentId === query.studentId) {
          const previous = untracked(this.retained);
          this.retained.set({ query, data });
          // A balance that moved since the last read has movements the history does not show yet
          // (a top-up, a use of the tutor): only then is the history read again.
          if (
            previous &&
            sameCreditQuery(previous.query, query) &&
            accountChanged(previous.data, data) &&
            this.historyQuery()
          )
            untracked(() => this.cursor.refreshHistory());
        }
      }
    });
    // Read again silently while the page is on screen, and at once when its tab comes back.
    pollEvery(() => this.refreshDetail(), {
      intervalMs: COURSE_CREDITS_POLL_MS,
      isBusy: () => this.detail.isLoading(),
    });
    // Angular 22 idles an undefined request without aborting its previous load.
    effect(() => {
      if (!this.studentQuery()) {
        this.detail.set(undefined);
        this.position.set(undefined);
      }
      if (!this.context.query()) this.roster.set(undefined);
    });
    effect(() => this.cursor.setHistoryQuery(this.historyQuery()));
  }
  /** Automatic refresh is one detail request; the history follows only when the account moved. */
  refreshDetail(): void {
    if (
      this.studentQuery() &&
      !this.detail.isLoading() &&
      canRetryCourseCredits(this.detail.error())
    )
      this.detail.reload();
    this.refreshPosition();
  }

  /** The V2 position follows the same refresh; a denial or a disabled economy stops asking. */
  refreshPosition(): void {
    if (
      this.studentQuery() &&
      !this.position.isLoading() &&
      canRefreshCreditEconomy(this.position.error())
    )
      this.position.reload();
  }
}

/** Whether the account moved between two reads: its exact amounts or its unsettled uses. */
function accountChanged(before: ProfessorCreditStudent, after: ProfessorCreditStudent): boolean {
  const account = (student: ProfessorCreditStudent): string =>
    JSON.stringify([student.balance, student.financialQuality.pendingAttempts]);
  return account(before) !== account(after);
}
