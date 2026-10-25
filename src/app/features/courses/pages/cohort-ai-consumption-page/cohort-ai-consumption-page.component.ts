import { LiveAnnouncer } from '@angular/cdk/a11y';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  DestroyRef,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericDisclosure,
  GenericDrawer,
  GenericInput,
  GenericPagination,
  GenericSkeleton,
  GenericStat,
  GenericTable,
  GenericTableCell,
  type GenericTableRow,
} from '@2026-p4-fe/ui';
import { I18nPort } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { HelpHintBesideTitleDirective } from '../../../../core/ui/help-hint/help-hint-beside-title.directive';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseTabHeaderComponent } from '../../../../shared/ui/course-tab-header/course-tab-header.component';
import { CourseAiSectionNavComponent } from '../../ui/course-ai-section-nav/course-ai-section-nav.component';
import { CourseAiActivityComponent } from '../course-ai-activity/course-ai-activity.component';
import { COURSES_HELP_TOPICS } from '../../help-topics';
import { CourseAiConsumptionService } from '../../data-access/course-ai-consumption.service';
import { CourseAiTopUpRunStore } from '../../data-access/course-ai-top-up-run.store';
import {
  COURSE_AI_BULK_LIMIT,
  type CourseAiQuery,
  courseAiAllocation,
  courseAiCoversMinimum,
  courseAiDefaultRange,
  courseAiRangeError,
} from '../../data-access/course-ai-consumption.models';
import { isParticipantActive } from '../../data-access/cohort-groups.models';
import { getParticipantDisplayName } from '../../data-access/cohort-participant.models';
import { domainLabel } from '../../../admin/slices/17-ai-consumption/data-access/ai-domain-labels';
import { ApiError } from '../../../../core/models/problem-details.model';
import { IdempotencyKeyTracker } from '../../../admin/slices/17-ai-consumption/data-access/idempotency-key';
import { formatUsd } from '../../../admin/slices/17-ai-consumption/data-access/decimal-usd';
import {
  describeConsumptionError,
  toConsumptionProblem,
} from '../../../admin/slices/17-ai-consumption/data-access/consumption-error';

type SortKey = 'allocated' | 'consumed' | 'remaining';
interface Row extends GenericTableRow {
  id: string;
  name: string;
  active: boolean;
  rosterMissing: boolean;
  allocated: string | null;
  consumed: string | null;
  remaining: string | null;
}
interface RankedRow extends Row {
  allocatedRank: number;
  consumedRank: number;
  remainingRank: number;
}
const RANK_TO_AMOUNT = {
  allocatedRank: 'allocated',
  consumedRank: 'consumed',
  remainingRank: 'remaining',
} as const;

@Component({
  selector: 'app-cohort-ai-consumption-page',
  standalone: true,
  imports: [
    CourseTabHeaderComponent,
    CourseAiSectionNavComponent,
    CourseAiActivityComponent,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericDisclosure,
    GenericDrawer,
    GenericInput,
    GenericPagination,
    GenericSkeleton,
    GenericStat,
    GenericTable,
    GenericTableCell,
    OverlayFocusDirective,
    HelpHintBesideTitleDirective,
    HelpHintComponent,
    ErrorStateComponent,
  ],
  templateUrl: './cohort-ai-consumption-page.component.html',
  styleUrl: './cohort-ai-consumption-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortAiConsumptionPageComponent {
  readonly i18n = inject(I18nPort);
  /** Approved help beside the budget concepts. */
  protected readonly help = COURSES_HELP_TOPICS;
  private readonly service = inject(CourseAiConsumptionService);
  private readonly facade = inject(CohortContextFacade);
  private readonly destroyRef = inject(DestroyRef);
  private readonly keys = new IdempotencyKeyTracker();
  private cohortGeneration = 0;
  private readonly topUps = inject(CourseAiTopUpRunStore);
  readonly cohortId = computed(() =>
    this.aiEnabled() && !this.facade.isStudent() ? this.facade.cohort()?.id : undefined,
  );
  readonly topUpRun = computed(() => this.topUps.runFor(this.cohortId()));
  private readonly table = viewChild<GenericTable>('studentsTable');
  private readonly heading = viewChild<ElementRef<HTMLElement>>('studentHeading');
  private readonly amountControl = viewChild<GenericInput, ElementRef<HTMLElement>>(
    'amountControl',
    { read: ElementRef },
  );
  private readonly injector = inject(Injector);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly fromControl = viewChild<GenericInput, ElementRef<HTMLElement>>('fromControl', {
    read: ElementRef,
  });
  readonly aiEnabled = computed(() => this.facade.cohort()?.aiEnabled === true);
  readonly canWrite = this.facade.canWrite;
  readonly from = signal(courseAiDefaultRange().from);
  readonly to = signal(courseAiDefaultRange().to);
  readonly range = signal(courseAiDefaultRange());
  readonly rangeError = signal(false);
  readonly invalidRangeField = signal<'from' | 'to' | null>(null);
  private readonly toControl = viewChild<GenericInput, ElementRef<HTMLElement>>('toControl', {
    read: ElementRef,
  });
  readonly query = computed<CourseAiQuery | undefined>(() =>
    this.cohortId()
      ? {
          cohortId: this.cohortId()!,
          ...this.range(),
          includeNonAi: false,
        }
      : undefined,
  );
  readonly summary = this.service.summaryResource(this.query);
  readonly domains = this.service.domainsResource(this.query);
  readonly budget = this.service.budgetResource(this.cohortId);
  readonly assignments = this.service.studentsResource(this.cohortId);
  readonly roster = this.service.studentsRosterResource(this.cohortId);
  readonly rosterComplete = computed(
    () => !this.roster.error() && this.roster.value()?.complete === true,
  );
  readonly rosterPending = computed(
    () => !this.roster.error() && (this.roster.value()?.pendingPages ?? 0) > 0,
  );
  readonly analyticsError = computed(() => this.summary.error() ?? this.domains.error());
  readonly studentError = computed(() => this.assignments.error() ?? this.roster.error());
  readonly studentLoading = computed(() => this.assignments.isLoading() || this.roster.isLoading());
  readonly analyticsLoading = computed(() => this.summary.isLoading() || this.domains.isLoading());
  readonly canAssign = computed(
    () =>
      this.canWrite() &&
      this.rosterComplete() &&
      !this.budget.error() &&
      !this.budget.isLoading() &&
      !this.studentError() &&
      !this.studentLoading(),
  );
  readonly submitted = signal(false);
  readonly amountError = computed(() => {
    if (!this.submitted()) return '';
    const change = this.previewChange();
    if (!change?.count) return this.t('invalidAmount');
    if (this.editing()?.mode === 'add' && this.units(change.amount) === 0n)
      return this.t('positiveAmount');
    if (change.belowMinimum) return this.t('minimum');
    if (!this.canAssign()) return this.t('unavailable');
    if (
      this.editing()?.mode === 'add' &&
      this.topUpRun() &&
      this.topUpRun()?.amount !== change.amount
    )
      return this.t('pendingRunChanged');
    if (change.count > COURSE_AI_BULK_LIMIT) return this.t('tooMany');
    return change.delta > this.units(this.budget.value()?.availableUsd ?? '0')
      ? this.t('insufficient')
      : '';
  });
  readonly pageSize = 10;
  readonly skeletonRows = Array.from({ length: this.pageSize }, (_, index) => index);
  readonly search = signal('');
  readonly page = signal(0);
  readonly sort = signal<{ key: SortKey; direction: 'asc' | 'desc' } | null>(null);
  readonly editing = signal<{
    mode: 'single' | 'replace' | 'add';
    id?: string;
    name?: string;
  } | null>(null);
  readonly amount = signal('');
  readonly formError = signal('');
  readonly confirm = signal(false);
  readonly confirmDiscard = signal(false);
  private readonly writing = signal(false);
  /** Absolute writes belong to this page; top-ups keep running in the store after it closes. */
  readonly saving = computed(() => this.writing() || this.topUps.isRunning(this.cohortId()));
  readonly saved = signal('');
  readonly allRows = computed<Row[]>(() => {
    if (this.studentError() || this.studentLoading()) return [];
    const allocations = new Map(
      (this.assignments.value()?.items ?? []).map(row => [row.studentId, row]),
    );
    const participants = this.roster.value()?.students ?? [];
    const participantIds = new Set(participants.map(student => student.userId));
    const rows: Row[] = participants.map(student => {
      const allocation = allocations.get(student.userId);
      return {
        id: student.userId,
        name: getParticipantDisplayName(student).trim() || '—',
        active: isParticipantActive(student),
        rosterMissing: false,
        allocated: allocation?.allocatedUsd ?? null,
        consumed: allocation?.consumedUsd ?? null,
        remaining: allocation?.remainingUsd ?? null,
      };
    });
    // An unseen student is not historical until every roster page has been verified.
    if (!this.rosterComplete()) return rows;
    // Historical allocations still count in the pool even when Courses no longer returns the student.
    // Keep them visible and read-only; never infer current membership from a money record.
    for (const allocation of allocations.values()) {
      if (participantIds.has(allocation.studentId)) continue;
      rows.push({
        id: allocation.studentId,
        name: this.t('formerStudent'),
        active: false,
        rosterMissing: true,
        allocated: allocation.allocatedUsd,
        consumed: allocation.consumedUsd,
        remaining: allocation.remainingUsd,
      });
    }
    return rows;
  });
  readonly historicalCount = computed(() => this.allRows().filter(row => row.rosterMissing).length);
  /** Roster students with a display name, shared with the period activity section. */
  readonly rosterStudents = computed(() =>
    this.roster.error()
      ? []
      : (this.roster.value()?.students ?? [])
          .map(student => ({ id: student.userId, name: getParticipantDisplayName(student) }))
          .filter(student => student.name !== '—'),
  );
  readonly rosterNames = computed<Record<string, string>>(() =>
    Object.fromEntries(this.rosterStudents().map(student => [student.id, student.name])),
  );
  readonly activeRows = computed(() => this.allRows().filter(row => row.active));
  readonly filtered = computed(() => {
    const normalize = (value: string): string =>
      value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase()
        .trim();
    const query = normalize(this.search());
    const rows = this.allRows().filter(row => normalize(row.name).includes(query));
    const order = this.sort();
    if (!order) return rows;
    return rows.sort((a, b) => {
      const left = a[order.key];
      const right = b[order.key];
      if (left === null) return right === null ? 0 : 1;
      if (right === null) return -1;
      const x = this.units(left);
      const y = this.units(right);
      return (x < y ? -1 : x > y ? 1 : 0) * (order.direction === 'asc' ? 1 : -1);
    });
  });
  // GenericTable sorts its sortable columns too. Numeric ranks preserve exact decimal order
  // without converting money to floating point; separate keys keep the original amounts intact.
  // Until the backend offers a joined paginated query, filtering/sorting covers the collected
  // roster. Only the visible page needs ranks for the kit: never re-rank the entire cohort.
  readonly rows = computed<RankedRow[]>(() => {
    const visible = this.filtered().slice(
      this.page() * this.pageSize,
      (this.page() + 1) * this.pageSize,
    );
    const keys = ['allocated', 'consumed', 'remaining'] as const;
    const ranks = new Map<SortKey, Map<string, number>>();
    for (const key of keys) {
      const values = [
        ...new Set(visible.map(row => row[key]).filter((value): value is string => value !== null)),
      ];
      values.sort((left, right) =>
        this.units(left) < this.units(right) ? -1 : this.units(left) > this.units(right) ? 1 : 0,
      );
      ranks.set(key, new Map(values.map((value, index) => [value, index])));
    }
    return visible.map(row => {
      const unknownRank = this.sort()?.direction === 'desc' ? -1 : Number.MAX_SAFE_INTEGER;
      return {
        ...row,
        allocatedRank:
          row.allocated === null ? unknownRank : ranks.get('allocated')!.get(row.allocated)!,
        consumedRank:
          row.consumed === null ? unknownRank : ranks.get('consumed')!.get(row.consumed)!,
        remainingRank:
          row.remaining === null ? unknownRank : ranks.get('remaining')!.get(row.remaining)!,
      };
    });
  });
  readonly columns = computed(() => [
    { key: 'name', header: this.t('student') },
    ...(['allocated', 'consumed', 'remaining'] as const).map(key => ({
      key: `${key}Rank`,
      header: this.t(key),
      sortable: true,
      align: 'right' as const,
    })),
    ...(this.canWrite() ? [{ key: 'actions', header: this.t('actions') }] : []),
  ]);
  readonly domainColumns = computed(() =>
    ['domain', 'calls', 'cost'].map(key => ({
      key,
      header: this.t(key),
      align: this.columnAlignment(key),
    })),
  );
  readonly domainRows = computed(() =>
    this.domains.error() || this.domains.isLoading()
      ? []
      : (this.domains.value()?.items ?? []).map(row => ({
          domain: domainLabel(row.domain, this.i18n),
          calls: row.calls,
          cost: this.money(row.costUsd),
        })),
  );
  readonly providerColumns = computed(() =>
    ['provider', 'cost'].map(key => ({
      key,
      header: this.t(key),
      align: this.columnAlignment(key),
    })),
  );
  readonly providerRows = computed(() =>
    this.summary.error() || this.summary.isLoading()
      ? []
      : (this.summary.value()?.providers ?? []).map(row => ({
          provider: row.provider,
          cost: this.money(row.costUsd),
        })),
  );
  readonly previewChange = computed(() => {
    const amount = courseAiAllocation(this.amount());
    const edit = this.editing();
    if (amount === null || !edit) return null;
    // A pending run of the same amount targets only its own unconfirmed recipients.
    const run = edit.mode === 'add' && this.topUpRun()?.amount === amount ? this.topUpRun() : null;
    const targets =
      edit.mode === 'single'
        ? this.allRows().filter(row => row.id === edit.id)
        : this.activeRows().filter(
            row => !run || (run.keys.has(row.id) && !run.completed.has(row.id)),
          );
    let delta = 0n;
    let belowMinimum = false;
    for (const row of targets) {
      const current = this.units(row.allocated ?? '0.0000');
      const next = edit.mode === 'add' ? current + this.units(amount) : this.units(amount);
      const minimum =
        this.assignments.value()?.items.find(item => item.studentId === row.id)?.minimumUsd ??
        row.consumed ??
        '0.0000';
      if (edit.mode !== 'add' && !courseAiCoversMinimum(amount, minimum)) belowMinimum = true;
      delta += next - current;
    }
    return { count: targets.length, delta, belowMinimum, amount };
  });
  readonly editTitle = computed(() => {
    const edit = this.editing();
    return this.t(
      edit?.mode === 'add' ? 'addTitle' : edit?.mode === 'replace' ? 'replaceTitle' : 'singleTitle',
      { name: edit?.name ?? '' },
    );
  });
  readonly allocationHelp = computed(() =>
    this.t(this.editing()?.mode === 'add' ? 'addHint' : 'replaceHint').split(/(?<=[.!?])\s+/),
  );
  readonly pendingTopUpMessage = computed(() => {
    const run = this.topUpRun();
    return run
      ? this.t('resumeTopUp', {
          amount: this.money(run.amount),
          completed: run.completed.size,
          pending: run.keys.size - run.completed.size,
        })
      : '';
  });
  readonly confirmation = computed(() => {
    const change = this.previewChange();
    if (!change) return '';
    return this.t(this.editing()?.mode === 'add' ? 'confirmAdd' : 'confirmSet', {
      count: change.count,
      amount: this.money(change.amount),
    });
  });
  constructor() {
    effect(() => {
      this.cohortId();
      this.cohortGeneration++;
      this.editing.set(null);
      this.confirm.set(false);
      this.writing.set(false);
      this.keys.reset();
      this.page.set(0);
      this.search.set('');
      this.saved.set('');
      this.formError.set('');
    });
    effect(() => {
      if (!this.canWrite()) {
        this.editing.set(null);
        this.confirm.set(false);
      }
    });
    effect(() => {
      this.search();
      this.page.set(0);
    });
  }
  private columnAlignment(key: string): 'left' | 'right' {
    return key === 'domain' || key === 'provider' ? 'left' : 'right';
  }
  /** Resolve page copy through the active institutional dictionary. */
  t(key: string, params?: Record<string, string | number>): string {
    return this.i18n.t(`courses.aiConsumption.${key}`, params);
  }
  /** A calendar day of the applied range as dd/mm/yyyy, read from its text so it never shifts. */
  day(value: string): string {
    const [year, month, date] = value.split('-');
    return year && month && date ? `${date}/${month}/${year}` : value;
  }
  /** Format known costs while preserving the explicit unknown state. */
  money(value: string | null | undefined): string {
    return value == null ? this.t('unknown') : formatUsd(value, this.i18n.locale());
  }
  /** Scale backend USD strings to eight-decimal integer units for exact comparisons. */
  private units(value: string): bigint {
    const [whole, decimals = ''] = value.split('.');
    return BigInt(whole + decimals.slice(0, 8).padEnd(8, '0'));
  }
  /** Restore the signed eight-decimal scale: one integer digit plus eight fraction digits. */
  deltaMoney(value: bigint): string {
    const sign = value < 0n ? '-' : '';
    const text = (value < 0n ? -value : value).toString().padStart(9, '0');
    return this.money(`${sign}${text.slice(0, -8)}.${text.slice(-8)}`);
  }
  /** Editing clears the previous submitted error without changing the applied query. */
  setDate(field: 'from' | 'to', value: string): void {
    this[field].set(value);
    this.rangeError.set(false);
    this.invalidRangeField.set(null);
  }
  /** Apply only a valid UTC range and focus the field that needs correction. */
  applyRange(): void {
    const error = courseAiRangeError(this.from(), this.to());
    this.rangeError.set(error !== null);
    if (error) {
      const field = courseAiRangeError(this.from(), this.from()) === 'invalidDate' ? 'from' : 'to';
      this.invalidRangeField.set(field);
      afterNextRender(
        () =>
          (field === 'from' ? this.fromControl() : this.toControl())?.nativeElement
            .querySelector<HTMLInputElement>('input')
            ?.focus(),
        { injector: this.injector },
      );
      return;
    }
    this.invalidRangeField.set(null);
    this.range.set({ from: this.from(), to: this.to() });
  }
  /** The kit emits asc first; this page intentionally starts each monetary column at desc. */
  onSort(event: { key: string; direction: 'asc' | 'desc' }): void {
    const key = RANK_TO_AMOUNT[event.key as keyof typeof RANK_TO_AMOUNT];
    if (!key) return;
    const direction =
      this.sort()?.key === key && this.sort()?.direction === 'desc' ? 'asc' : 'desc';
    this.sort.set({ key, direction });
    this.page.set(0);
    this.table()?.sortKey.set(`${key}Rank`);
    this.table()?.sortDir.set(direction);
  }
  /** Reopening a partial top-up restores its amount and keeps its pending operation visible. */
  edit(mode: 'single' | 'replace' | 'add', id?: string): void {
    if (!this.aiEnabled() || !this.canAssign() || this.saving()) return;
    const row = this.allRows().find(item => item.id === id);
    if (mode === 'single' && !row?.active) return;
    this.submitted.set(false);
    this.editing.set({ mode, id, name: row?.name });
    this.amount.set(
      mode === 'single'
        ? (row?.allocated ?? '')
        : mode === 'add'
          ? (this.topUpRun()?.amount ?? '')
          : '',
    );
    this.formError.set('');
    this.saved.set('');
  }
  /** Close only the editor: pending keys must survive cancel to prevent duplicate credits. */
  closeEditor(): void {
    if (this.saving()) return;
    this.editing.set(null);
    this.confirm.set(false);
    this.formError.set('');
  }
  /** Move the single cohort pager and announce its visible range. */
  changePage(page: number): void {
    this.page.set(page);
    afterNextRender(
      () => {
        this.heading()?.nativeElement.focus();
        void this.announcer.announce(
          this.t('pageAnnouncement', {
            first: page * this.pageSize + 1,
            last: Math.min((page + 1) * this.pageSize, this.filtered().length),
            total: this.filtered().length,
          }),
        );
      },
      { injector: this.injector },
    );
  }
  /** Reload the lifetime course budget. */
  retryBudget(): void {
    this.budget.reload();
  }
  /** Reload both analytics queries with their current range. */
  retryAnalytics(): void {
    this.summary.reload();
    this.domains.reload();
  }
  /** Reload roster and assignments together. */
  retryStudents(): void {
    this.page.set(0);
    this.assignments.reload();
    this.roster.reload();
  }
  /** Hide retries for permission errors rather than reporting an empty successful result. */
  isDenied(error: unknown): boolean {
    return (
      (error instanceof HttpErrorResponse
        ? error.status
        : error instanceof ApiError
          ? error.problem.status
          : 0) === 403
    );
  }
  /** Distinguish economic capacity from conflicting or in-flight idempotency keys. */
  describeError(error: unknown): string {
    const status =
      error instanceof HttpErrorResponse
        ? error.status
        : error instanceof ApiError
          ? error.problem.status
          : 0;
    if (status === 409) {
      const problem: unknown =
        error instanceof ApiError
          ? error.problem
          : error instanceof HttpErrorResponse
            ? error.error
            : null;
      const fields =
        typeof problem === 'object' && problem !== null ? (problem as Record<string, unknown>) : {};
      const codes = [fields['type'], fields['code'], fields['error']]
        .filter((value): value is string => typeof value === 'string')
        .map(value => value.toLowerCase());
      if (codes.some(code => code.includes('idempotency'))) return this.t('idempotencyConflict');
      if (codes.some(code => code.includes('budget_exceeded') || code.includes('budget-exceeded')))
        return this.t('insufficient');
      return this.t('conflict');
    }
    if (status === 422) {
      // Name what the service refused (the lowest amount it accepts) instead of a fixed text.
      const problem = toConsumptionProblem(error);
      if (!problem.code) return this.t('minimum');
      const text = describeConsumptionError(problem, amount => this.money(amount));
      return this.i18n.t(text.messageKey, text.params);
    }
    return this.t(status === 403 ? 'denied' : 'unavailable');
  }
  /** Validate the draft before asking for an explicit write confirmation. */
  review(): void {
    this.submitted.set(true);
    this.formError.set('');
    if (this.amountError()) {
      afterNextRender(
        () => this.amountControl()?.nativeElement.querySelector<HTMLInputElement>('input')?.focus(),
        { injector: this.injector },
      );
      return;
    }
    this.confirm.set(true);
  }
  /** Drop the pending top-up so another amount can start; confirmed credits stay applied. */
  discardTopUp(): void {
    const cohort = this.cohortId();
    if (!cohort || this.saving()) return;
    this.topUps.discard(cohort);
    this.formError.set('');
    this.submitted.set(false);
    this.amount.set('');
  }

  /** Execute the confirmed command; late responses from a previous cohort are ignored. */
  save(): void {
    this.confirm.set(false);
    const change = this.previewChange();
    const edit = this.editing();
    const cohort = this.cohortId();
    if (!change || !edit || !cohort || !this.canAssign() || this.saving() || this.amountError())
      return;
    const generation = this.cohortGeneration;
    const ids =
      edit.mode === 'single'
        ? [edit.id!]
        : this.activeRows()
            .map(row => row.id)
            .sort();
    this.formError.set('');
    // Credits are per student, not atomic as a group. The root store keeps the run and its
    // requests alive across navigation; this page only reflects the outcome while it is open.
    if (edit.mode === 'add') {
      this.topUps
        .execute(cohort, change.amount, ids, this.t('topUpReason'))
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: run => {
            if (this.cohortGeneration !== generation || this.cohortId() !== cohort) return;
            if (!run) {
              this.editing.set(null);
              this.saved.set(this.t('success', { count: change.count }));
            } else {
              this.formError.set(
                this.t('partial', {
                  success: run.completed.size,
                  failed: run.keys.size - run.completed.size,
                }),
              );
            }
            this.retryBudget();
            this.retryStudents();
          },
          error: () => {
            if (this.cohortGeneration !== generation) return;
            this.formError.set(this.t('failed'));
          },
        });
      return;
    }
    this.writing.set(true);
    const key = this.keys.keyFor({ cohort, ids, amount: change.amount, mode: edit.mode });
    const operation =
      edit.mode === 'single'
        ? this.service.assign(cohort, ids[0], change.amount, key)
        : this.service.assignBulk(cohort, ids, change.amount, key);
    operation.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (this.cohortGeneration !== generation || this.cohortId() !== cohort) return;
        this.keys.reset();
        this.writing.set(false);
        this.editing.set(null);
        this.saved.set(this.t('success', { count: ids.length }));
        this.retryBudget();
        this.retryStudents();
      },
      error: (error: unknown) => {
        if (this.cohortGeneration !== generation) return;
        this.writing.set(false);
        this.formError.set(this.describeError(error));
      },
    });
  }
}
