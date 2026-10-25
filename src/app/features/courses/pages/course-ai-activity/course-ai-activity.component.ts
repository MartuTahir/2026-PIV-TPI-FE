import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericPagination,
  GenericSelect,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { creditErrorKey } from '../../../../shared/ai-credits/data-access/ai-credit-format';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  COURSE_CREDIT_TABLE_PAGE_SIZE,
  canRetryCourseCredits,
  compareCreditDecimal,
  courseCreditCost,
  courseCreditDomain,
  courseCreditDomainsByCost,
  knownCourseCreditCost,
  loadAllCourseCreditStudents,
} from '../../data-access/course-ai-credit-context';
import { CourseAiCreditCursorStore } from '../../data-access/course-ai-credit-cursor.store';
import type {
  CourseCreditQuery,
  CreditGranularity,
} from '../../data-access/course-ai-credit.models';
import { CourseAiCreditsService } from '../../data-access/course-ai-credits.service';
import { CourseCreditPhysicalComponent } from '../../ui/course-credit-physical/course-credit-physical.component';

/** Features named in a student row before folding the rest into "+N". */
const ROW_DOMAINS = 2;

/** Case- and accent-insensitive text for the name search. */
function searchable(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

interface SpendStudent {
  id: string;
  name: string;
  /** Known cost as the backend sent it, for ordering; null when the student has no records. */
  amount: string | null;
  cost: string;
  domains: string;
}
type SpendRow = SpendStudent & GenericTableRow & { costRank: number };
type SortKey = 'name' | 'costRank';

/**
 * Period activity of the AI Consumption section: cost over time and cost per student, for the same
 * applied date range as the rest of the section. Costs are USD from the backend, never credits.
 * The per-student table works like the course budget table: search, sortable columns and pages.
 */
@Component({
  selector: 'app-course-ai-activity',
  imports: [
    RouterLink,
    TPipe,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericPagination,
    GenericSelect,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    ErrorStateComponent,
    CourseCreditPhysicalComponent,
  ],
  providers: [CourseAiCreditCursorStore],
  templateUrl: './course-ai-activity.component.html',
  styleUrl: './course-ai-activity.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseAiActivityComponent {
  readonly i18n = inject(I18nPort);
  readonly cursor = inject(CourseAiCreditCursorStore);
  private readonly session = inject(TokenStoreService);
  private readonly facade = inject(CohortContextFacade);
  private readonly service = inject(CourseAiCreditsService);
  private readonly table = viewChild<GenericTable>('spendTable');

  /** Applied date range of the section (inclusive UTC days). */
  readonly range = input.required<{ from: string; to: string }>();
  /** Display names of the course roster, by user id. */
  readonly names = input<Record<string, string>>({});
  /** Course students, listed even when they have no AI records in the period. */
  readonly rosterStudents = input<{ id: string; name: string }[]>([]);

  readonly pageSize = COURSE_CREDIT_TABLE_PAGE_SIZE;
  readonly search = signal('');
  readonly page = signal(0);
  readonly sort = signal<{ key: SortKey; direction: 'asc' | 'desc' }>({
    key: 'costRank',
    direction: 'desc',
  });
  readonly granularity = signal<CreditGranularity>('day');
  readonly granularityOptions = computed(() =>
    (['day', 'week', 'month'] as const).map(value => ({
      value,
      label: this.i18n.t('courseAiCredits.period.' + value),
    })),
  );
  readonly errorKey = creditErrorKey;
  readonly canRetry = canRetryCourseCredits;

  readonly query = computed<CourseCreditQuery | undefined>(() => {
    const subjectId = this.session.userId();
    const cohort = this.facade.cohort();
    return subjectId && cohort?.aiEnabled === true && !this.facade.isStudent()
      ? { subjectId, cohortId: cohort.id, ...this.range(), granularity: this.granularity() }
      : undefined;
  });
  readonly summary = this.service.summaryResource(this.query);
  /** The evolution keeps its last report while a new granularity or range loads. */
  readonly evolution = computed(() =>
    this.summary.hasValue() ? this.summary.value()?.physical : undefined,
  );

  /** The per-student list does not depend on the chart granularity: changing it keeps the rows. */
  private readonly studentsQuery = computed<CourseCreditQuery | undefined>(() => {
    const query = this.query();
    return query ? { ...query, granularity: 'day' } : undefined;
  });
  readonly studentsCurrent = computed(() => this.cursor.isStudentsQuery(this.studentsQuery()));
  /** Every page is read before the table is shown, so search, order and pages cover everyone. */
  readonly allLoaded = computed(
    () =>
      this.studentsCurrent() &&
      this.cursor.studentsAsOf() !== null &&
      this.cursor.studentsNextCursor() === null,
  );
  private readonly loadedStudents = computed(() =>
    this.studentsCurrent() ? this.cursor.studentItems() : [],
  );
  /** Students with records, plus roster students without any AI record in the period. */
  private readonly allRows = computed<SpendStudent[]>(() => {
    const rows = this.loadedStudents().map((student): SpendStudent => {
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
        amount: knownCourseCreditCost(student.physical.totals.costs),
        cost: courseCreditCost(student.physical.totals.costs, this.i18n),
        domains:
          rest > 0
            ? `${named} ${this.i18n.t('courseAiCredits.students.moreDomains', { count: rest })}`
            : named,
      };
    });
    const loaded = new Set(rows.map(row => row.id));
    for (const student of this.rosterStudents()) {
      if (loaded.has(student.id)) continue;
      rows.push({
        id: student.id,
        name: student.name,
        amount: null,
        cost: this.i18n.t('courseAiCredits.students.noUsage'),
        domains: '',
      });
    }
    return rows;
  });
  readonly filtered = computed(() => {
    const term = searchable(this.search());
    const rows = this.allRows().filter(row => searchable(row.name).includes(term));
    const { key, direction } = this.sort();
    const factor = direction === 'asc' ? 1 : -1;
    const locale = this.i18n.locale();
    return rows.sort((a, b) => {
      if (key === 'name') return a.name.localeCompare(b.name, locale) * factor;
      // Students without records go last in both directions: null is not zero.
      if (a.amount === null) return b.amount === null ? a.name.localeCompare(b.name, locale) : 1;
      if (b.amount === null) return -1;
      return compareCreditDecimal(a.amount, b.amount) * factor;
    });
  });
  /** One page reaches the kit; the rank keeps its own column sort equal to the page order. */
  readonly rows = computed<SpendRow[]>(() => {
    const start = this.page() * this.pageSize;
    const desc = this.sort().direction === 'desc';
    return this.filtered()
      .slice(start, start + this.pageSize)
      .map((row, index, page) => ({
        ...row,
        costRank: desc ? page.length - index : index,
      }));
  });
  readonly columns = computed<GenericTableColumn[]>(() => [
    { key: 'name', header: this.i18n.t('courseAiCredits.students.name'), sortable: true },
    {
      key: 'costRank',
      header: this.i18n.t('courseAiCredits.students.cost'),
      align: 'right',
      sortable: true,
    },
    { key: 'domains', header: this.i18n.t('courseAiCredits.students.domains') },
  ]);

  constructor() {
    // Angular 22 idles an undefined request without aborting its previous load.
    effect(() => {
      if (!this.query()) this.summary.set(undefined);
    });
    effect(() => this.cursor.setStudentsQuery(this.studentsQuery()));
    loadAllCourseCreditStudents(this.cursor, () => this.studentsCurrent());
    effect(() => {
      this.search();
      this.page.set(0);
    });
    effect(() => {
      const lastPage = Math.max(0, Math.ceil(this.filtered().length / this.pageSize) - 1);
      this.page.update(page => Math.min(page, lastPage));
    });
  }

  setGranularity(value: string): void {
    if (value === 'day' || value === 'week' || value === 'month') this.granularity.set(value);
  }

  /** Each column starts from the most relevant order: highest spend first, names A to Z. */
  onSort(event: { key: string; direction: 'asc' | 'desc' }): void {
    if (event.key !== 'name' && event.key !== 'costRank') return;
    const current = this.sort();
    const first = event.key === 'name' ? 'asc' : 'desc';
    const direction =
      current.key === event.key ? (current.direction === 'asc' ? 'desc' : 'asc') : first;
    this.sort.set({ key: event.key, direction });
    this.page.set(0);
    this.table()?.sortKey.set(event.key);
    this.table()?.sortDir.set(direction);
  }

  /** A student's detail lives in the Credits section. */
  studentLink(studentId: string): string[] {
    return [
      '/courses',
      this.query()?.cohortId ?? '',
      'ai-consumption',
      'credits',
      'students',
      studentId,
    ];
  }
}
