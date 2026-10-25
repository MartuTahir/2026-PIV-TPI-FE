import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericDisclosure,
  GenericEmptyState,
  GenericInput,
  GenericSearchField,
  GenericSkeleton,
  GenericStat,
  GenericTable,
  GenericTableCell,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type { ProfessorCreditSummary } from '../../data-access/course-ai-credit.models';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import {
  creditErrorKey,
  formatCreditDecimal,
} from '../../../../shared/ai-credits/data-access/ai-credit-format';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';
import { CourseTabHeaderComponent } from '../../../../shared/ui/course-tab-header/course-tab-header.component';
import {
  canRetryCourseCredits,
  compareCreditDecimal,
  courseCreditCost,
  courseCreditDomain,
  courseCreditDomainsByCost,
  courseCreditStudentAlert,
  createCourseCreditContext,
  knownCourseCreditCost,
  refreshCourseCreditsAutomatically,
} from '../../data-access/course-ai-credit-context';
import { CourseAiCreditCursorStore } from '../../data-access/course-ai-credit-cursor.store';
import { CourseAiCreditsService } from '../../data-access/course-ai-credits.service';
import { CourseAiConsumptionService } from '../../data-access/course-ai-consumption.service';
import { getParticipantDisplayName } from '../../data-access/cohort-participant.models';

/** Features named in a student row before folding the rest into "+N". */
const ROW_DOMAINS = 2;
/** Features named in the course summary. */
const COURSE_DOMAINS = 3;
/** Roster matches listed under the table when the student has no loaded row. */
const ROSTER_MATCHES = 8;

/** Case- and accent-insensitive text for the name search. */
function searchable(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * Course credits for professors: what the course spent, on what, and how much each student spent.
 * Movements, reservations and evolution live in each student's detail.
 */
@Component({
  selector: 'app-cohort-ai-credits-page',
  imports: [
    DatePipe,
    RouterLink,
    TPipe,
    BackLinkComponent,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericDisclosure,
    GenericEmptyState,
    GenericInput,
    GenericSearchField,
    GenericSkeleton,
    GenericStat,
    GenericTable,
    GenericTableCell,
    ErrorStateComponent,
    CourseTabHeaderComponent,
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
  private readonly router = inject(Router);
  readonly search = signal('');
  readonly roster = inject(CourseAiConsumptionService).studentsRosterResource(
    () => this.context.query()?.cohortId,
  );
  /** Course roster with display names; empty when the Courses read failed. */
  private readonly rosterStudents = computed(() => {
    if (this.roster.error()) return [];
    return (this.roster.value()?.content ?? [])
      .filter(student => Boolean(student.userId))
      .map(student => ({ id: student.userId, name: getParticipantDisplayName(student) }))
      .filter(student => student.name !== '—');
  });
  readonly names = computed<Record<string, string>>(() =>
    Object.fromEntries(this.rosterStudents().map(student => [student.id, student.name])),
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
  /** Course cost for the period, as reported (an unknown total shows its known subtotal). */
  readonly courseCost = computed(() => {
    const data = this.displayed();
    return data ? courseCreditCost(data.physical.totals.costs, this.i18n) : '';
  });
  /** The features that cost the most in the period, most expensive first. */
  readonly courseTopDomains = computed(() =>
    courseCreditDomainsByCost(this.displayed()?.physical.domains ?? [])
      .slice(0, COURSE_DOMAINS)
      .map(domain => ({
        key: domain.key ?? 'unknown',
        label: courseCreditDomain(domain.key, this.i18n),
        cost: courseCreditCost(domain.totals.costs, this.i18n),
      })),
  );
  readonly studentsCurrent = computed(
    () => JSON.stringify(this.cursor.studentsContext()) === JSON.stringify(this.context.query()),
  );
  private readonly loadedStudents = computed(() =>
    this.studentsCurrent() ? this.cursor.studentItems() : [],
  );
  /** Loaded students, highest spend first by the backend's cost figures. */
  readonly studentRows = computed<GenericTableRow[]>(() =>
    [...this.loadedStudents()]
      .sort((a, b) =>
        compareCreditDecimal(
          knownCourseCreditCost(b.physical.totals.costs),
          knownCourseCreditCost(a.physical.totals.costs),
        ),
      )
      .map(student => {
        const domains = courseCreditDomainsByCost(student.physical.domains);
        const named = domains
          .slice(0, ROW_DOMAINS)
          .map(domain => courseCreditDomain(domain.key, this.i18n))
          .join(' · ');
        const rest = domains.length - ROW_DOMAINS;
        return {
          id: student.studentId,
          name:
            this.names()[student.studentId] ?? this.i18n.t('courseAiCredits.students.unknownName'),
          cost: courseCreditCost(student.physical.totals.costs, this.i18n),
          domains:
            rest > 0
              ? `${named} ${this.i18n.t('courseAiCredits.students.moreDomains', { count: rest })}`
              : named,
          consumed: formatCreditDecimal(student.balance.consumed.credits, this.i18n.locale()),
          alert: courseCreditStudentAlert(student, this.i18n),
        };
      }),
  );
  readonly filteredRows = computed(() => {
    const term = searchable(this.search());
    return term
      ? this.studentRows().filter(row => searchable(String(row['name'])).includes(term))
      : this.studentRows();
  });
  /** Course students that match the search but have no loaded row: their detail can still open. */
  readonly rosterMatches = computed(() => {
    const term = searchable(this.search());
    if (!term) return [];
    const loaded = new Set(this.loadedStudents().map(student => student.studentId));
    return this.rosterStudents()
      .filter(student => !loaded.has(student.id) && searchable(student.name).includes(term))
      .slice(0, ROSTER_MATCHES);
  });
  /** One course-level note instead of repeating "no limit" on every row. */
  readonly noLimit = computed(() => {
    const students = this.loadedStudents();
    return (
      students.length > 0 &&
      students.every(student => student.availability.status === 'NOT_ENFORCED')
    );
  });
  readonly studentColumns = computed<GenericTableColumn[]>(() => [
    { key: 'name', header: this.i18n.t('courseAiCredits.students.name') },
    { key: 'cost', header: this.i18n.t('courseAiCredits.students.cost'), align: 'right' },
    { key: 'domains', header: this.i18n.t('courseAiCredits.students.domains') },
    {
      key: 'consumed',
      header: this.i18n.t('courseAiCredits.students.consumed'),
      align: 'right',
      priority: 'secondary',
    },
    ...(this.studentRows().some(row => row['alert'])
      ? [{ key: 'alert', header: this.i18n.t('courseAiCredits.students.alert') }]
      : []),
  ]);
  studentLink(studentId: string): string[] {
    return [
      '/courses',
      this.context.cohortId() ?? '',
      'ai-consumption',
      'credits',
      'students',
      studentId,
    ];
  }
  openStudent(row: GenericTableRow): void {
    void this.router.navigate(this.studentLink(String(row['id'])));
  }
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
    refreshCourseCreditsAutomatically(() => this.refresh());
    // Angular 22 idles an undefined request without aborting its previous load.
    effect(() => {
      if (!this.context.query()) {
        this.summary.set(undefined);
        this.roster.set(undefined);
      }
    });
    effect(() => this.cursor.setStudentsQuery(this.context.query()));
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
