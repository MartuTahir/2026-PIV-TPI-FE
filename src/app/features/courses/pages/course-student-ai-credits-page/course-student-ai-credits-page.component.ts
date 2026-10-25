import { DOCUMENT, DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  DestroyRef,
  untracked,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericBackLink,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericEmptyState,
  GenericInput,
  GenericSelect,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { pollEvery } from '../../../../core/utils/poll-every';
import type { ProfessorCreditStudent } from '../../data-access/course-ai-credit.models';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { creditErrorKey } from '../../../../shared/ai-credits/data-access/ai-credit-format';
import type { CreditHistoryView } from '../../../../shared/ai-credits/data-access/ai-credit.models';
import { CreditAvailabilityComponent } from '../../../../shared/ai-credits/ui/credit-availability/credit-availability.component';
import { CourseTabHeaderComponent } from '../../../../shared/ui/course-tab-header/course-tab-header.component';
import {
  canRetryCourseCredits,
  createCourseCreditContext,
} from '../../data-access/course-ai-credit-context';
import { CourseAiCreditCursorStore } from '../../data-access/course-ai-credit-cursor.store';
import { CourseAiCreditsService } from '../../data-access/course-ai-credits.service';
import { CourseAiConsumptionService } from '../../data-access/course-ai-consumption.service';
import { getParticipantDisplayName } from '../../data-access/cohort-participant.models';
import { CourseCreditFinancialComponent } from '../../ui/course-credit-financial/course-credit-financial.component';
import { CourseCreditPhysicalComponent } from '../../ui/course-credit-physical/course-credit-physical.component';
import { CourseCreditHistoryComponent } from '../../ui/course-credit-history/course-credit-history.component';

@Component({
  selector: 'app-course-student-ai-credits-page',
  imports: [
    DatePipe,
    TPipe,
    GenericBackLink,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericEmptyState,
    GenericInput,
    GenericSelect,
    GenericSkeleton,
    ErrorStateComponent,
    CourseTabHeaderComponent,
    CourseCreditFinancialComponent,
    CourseCreditPhysicalComponent,
    CourseCreditHistoryComponent,
    CreditAvailabilityComponent,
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
  readonly section = signal('activity');
  readonly activityType = signal('usage');
  readonly activityOptions = computed(() => [
    { value: 'usage', label: this.i18n.t('courseAiCredits.activity.usage') },
    { value: 'periods', label: this.i18n.t('courseAiCredits.activity.periods') },
    { value: 'MOVEMENTS', label: this.i18n.t('courseAiCredits.activity.movements') },
    { value: 'RESERVATIONS', label: this.i18n.t('courseAiCredits.activity.reservations') },
  ]);
  setActivityType(value: string): void {
    if (
      value !== 'usage' &&
      value !== 'periods' &&
      value !== 'MOVEMENTS' &&
      value !== 'RESERVATIONS'
    )
      return;
    this.activityType.set(value);
    if (value === 'MOVEMENTS' || value === 'RESERVATIONS') this.view.set(value);
  }

  readonly roster = inject(CourseAiConsumptionService).studentsRosterResource(
    () => this.context.query()?.cohortId,
  );
  readonly names = computed<Record<string, string>>(() => {
    if (this.roster.error()) return {};
    return Object.fromEntries(
      (this.roster.value()?.content ?? [])
        .map((student): [string, string] => [student.userId, getParticipantDisplayName(student)])
        .filter(([, name]) => name !== '—'),
    );
  });
  readonly granularityOptions = computed(() =>
    ['day', 'week', 'month'].map(value => ({
      value,
      label: this.i18n.t('courseAiCredits.period.' + value),
    })),
  );
  readonly errorKey = creditErrorKey;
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
  readonly name = computed(
    () =>
      this.names()[this.context.studentId() ?? ''] ??
      this.i18n.t('courseAiCredits.students.unknownName'),
  );
  private readonly retained = signal<{ key: string; data: ProfessorCreditStudent } | undefined>(
    undefined,
  );
  readonly displayed = computed(() => {
    const query = this.studentQuery();
    if (!query || !canRetryCourseCredits(this.detail.error())) return undefined;
    const retained = this.retained();
    return retained?.key === JSON.stringify(query) ? retained.data : undefined;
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
  readonly historyCurrent = computed(
    () => JSON.stringify(this.cursor.historyContext()) === JSON.stringify(this.historyQuery()),
  );
  constructor() {
    effect(() => {
      const query = this.studentQuery();
      if (!query) {
        this.retained.set(undefined);
        return;
      }
      if (this.detail.status() === 'resolved' && this.detail.hasValue()) {
        const data = this.detail.value();
        if (data?.courseCohortId === query.cohortId && data.studentId === query.studentId)
          this.retained.set({ key: JSON.stringify(query), data });
      }
    });
    pollEvery(() => this.refresh(), { intervalMs: 30_000 });
    const document = inject(DOCUMENT);
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') this.refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', onVisible));
    let wasHistory = false;
    effect(() => {
      const visible =
        this.section() === 'activity' &&
        ['MOVEMENTS', 'RESERVATIONS'].includes(this.activityType());
      if (visible && !wasHistory)
        untracked(() => {
          if (
            this.historyCurrent() &&
            this.cursor.historyAsOf() &&
            !this.cursor.historyPage.isLoading()
          )
            this.cursor.refreshHistory();
        });
      wasHistory = visible;
    });
    // Angular 22 idles an undefined request without aborting its previous load.
    effect(() => {
      if (!this.studentQuery()) this.detail.set(undefined);
      if (!this.context.query()) this.roster.set(undefined);
    });
    effect(() => this.cursor.setHistoryQuery(this.historyQuery()));
  }
  refresh(): void {
    if (
      !this.studentQuery() ||
      this.detail.isLoading() ||
      !canRetryCourseCredits(this.detail.error())
    )
      return;
    this.detail.reload();
    if (!this.roster.isLoading() && canRetryCourseCredits(this.roster.error()))
      this.roster.reload();
  }
}
