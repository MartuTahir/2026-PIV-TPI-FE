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
import { RouterLink } from '@angular/router';

import {
  GenericBackLink,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericViewToggle,
  type ViewMode,
  GenericDisclosure,
  GenericEmptyState,
  GenericInput,
  GenericSelect,
  GenericSkeleton,
  GenericTabs,
  GenericTable,
  GenericTableCell,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { pollEvery } from '../../../../core/utils/poll-every';
import type { ProfessorCreditSummary } from '../../data-access/course-ai-credit.models';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import {
  creditErrorKey,
  formatCreditDecimal,
} from '../../../../shared/ai-credits/data-access/ai-credit-format';
import type { CreditHistoryView } from '../../../../shared/ai-credits/data-access/ai-credit.models';
import { CourseTabHeaderComponent } from '../../../../shared/ui/course-tab-header/course-tab-header.component';
import {
  canRetryCourseCredits,
  courseCreditCost,
  courseCreditStudentState,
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
  selector: 'app-cohort-ai-credits-page',
  imports: [
    DatePipe,
    RouterLink,
    TPipe,
    GenericBackLink,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericViewToggle,
    GenericDisclosure,
    GenericEmptyState,
    GenericInput,
    GenericSelect,
    GenericSkeleton,
    GenericTabs,
    GenericTable,
    GenericTableCell,
    ErrorStateComponent,
    CourseTabHeaderComponent,
    CourseCreditFinancialComponent,
    CourseCreditPhysicalComponent,
    CourseCreditHistoryComponent,
  ],
  providers: [CourseAiCreditCursorStore],
  templateUrl: './cohort-ai-credits-page.component.html',
  styleUrl: './cohort-ai-credits-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortAiCreditsPageComponent {
  readonly i18n = inject(I18nPort);
  readonly context = createCourseCreditContext();
  readonly cursor = inject(CourseAiCreditCursorStore);
  private readonly service = inject(CourseAiCreditsService);
  readonly view = signal<CreditHistoryView>('MOVEMENTS');
  readonly section = signal('students');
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

  readonly sectionTabs = computed(() =>
    ['students', 'activity'].map(id => ({
      id,
      label: this.i18n.t('courseAiCredits.layout.' + id),
    })),
  );
  readonly studentViewMode = signal<ViewMode>('list');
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
  readonly summary = this.service.summaryResource(this.context.query);
  private readonly retained = signal<{ key: string; data: ProfessorCreditSummary } | undefined>(
    undefined,
  );
  readonly displayed = computed(() => {
    const query = this.context.query();
    if (!query || !canRetryCourseCredits(this.summary.error())) return undefined;
    const retained = this.retained();
    return retained?.key === JSON.stringify(query) ? retained.data : undefined;
  });
  readonly historyQuery = computed(() => {
    const q = this.context.query();
    return q
      ? { subjectId: q.subjectId, cohortId: q.cohortId, ...this.context.range(), view: this.view() }
      : undefined;
  });
  readonly studentsCurrent = computed(
    () => JSON.stringify(this.cursor.studentsContext()) === JSON.stringify(this.context.query()),
  );
  readonly historyCurrent = computed(
    () => JSON.stringify(this.cursor.historyContext()) === JSON.stringify(this.historyQuery()),
  );
  readonly studentRows = computed<GenericTableRow[]>(() => {
    if (!this.studentsCurrent()) return [];
    return this.cursor.studentItems().map(student => ({
      id: student.studentId,
      name: this.names()[student.studentId] ?? this.i18n.t('courseAiCredits.students.unknownName'),
      cost: courseCreditCost(student.physical.totals.costs, this.i18n),
      consumed: formatCreditDecimal(student.balance.consumed.credits, this.i18n.locale()),
      available: formatCreditDecimal(student.balance.available.credits, this.i18n.locale()),
      status: courseCreditStudentState(student, this.i18n),
    }));
  });
  readonly studentColumns = computed(() => [
    { key: 'name', header: this.i18n.t('courseAiCredits.students.name') },
    ...['cost', 'consumed', 'available', 'status'].map(key => ({
      key,
      header: this.i18n.t('courseAiCredits.students.' + key),
    })),
    { key: 'detail', header: this.i18n.t('courseAiCredits.students.detail') },
  ]);
  constructor() {
    effect(() => {
      const query = this.context.query();
      if (!query) {
        this.retained.set(undefined);
        return;
      }
      if (this.summary.status() === 'resolved' && this.summary.hasValue()) {
        const data = this.summary.value();
        if (data?.courseCohortId === query.cohortId)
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
      if (!this.context.query()) {
        this.summary.set(undefined);
        this.roster.set(undefined);
      }
    });
    effect(() => this.cursor.setStudentsQuery(this.context.query()));
    effect(() => this.cursor.setHistoryQuery(this.historyQuery()));
  }
  refresh(): void {
    if (
      !this.context.query() ||
      this.summary.isLoading() ||
      !canRetryCourseCredits(this.summary.error())
    )
      return;
    this.summary.reload();
    this.cursor.refreshStudentsInBackground();
    if (!this.roster.isLoading() && canRetryCourseCredits(this.roster.error()))
      this.roster.reload();
  }
}
