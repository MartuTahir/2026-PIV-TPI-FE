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
  GenericCard,
  GenericConfirmModal,
  GenericDrawer,
  GenericInput,
  GenericPagination,
  GenericTitle,
  GenericSkeleton,
  GenericStat,
  GenericTable,
  GenericTableCell,
  GenericTableRow,
} from '@2026-p4-fe/ui';
import { I18nPort } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { HelpHintBesideTitleDirective } from '../../../../core/ui/help-hint/help-hint-beside-title.directive';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseAiConsumptionService } from '../../data-access/course-ai-consumption.service';
import {
  courseAiAllocation,
  courseAiCoversMinimum,
  CourseAiQuery,
  courseAiDefaultRange,
  courseAiRangeError,
} from '../../data-access/course-ai-consumption.models';
import { domainLabelKey } from '../../../admin/slices/17-ai-consumption/data-access/ai-domain-labels';
import { ApiError } from '../../../../core/models/problem-details.model';
import { IdempotencyKeyTracker } from '../../../admin/slices/17-ai-consumption/data-access/idempotency-key';
import { formatUsd } from '../../../admin/slices/17-ai-consumption/data-access/decimal-usd';

interface TopUpRun {
  fingerprint: string;
  keys: ReadonlyMap<string, string>;
  completed: ReadonlySet<string>;
}
type SortKey = 'allocated' | 'consumed' | 'remaining';
interface Row extends GenericTableRow {
  id: string;
  name: string;
  active: boolean;
  allocated: string | null;
  consumed: string | null;
  remaining: string | null;
}
@Component({
  selector: 'app-cohort-ai-consumption-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericConfirmModal,
    GenericDrawer,
    GenericInput,
    GenericPagination,
    GenericTitle,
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
  private readonly service = inject(CourseAiConsumptionService);
  private readonly facade = inject(CohortContextFacade);
  private readonly destroyRef = inject(DestroyRef);
  private readonly keys = new IdempotencyKeyTracker();
  private cohortGeneration = 0;
  readonly topUpRun = signal<TopUpRun | null>(null);
  readonly cohortId = computed(() =>
    this.aiEnabled() && !this.facade.isStudent() ? this.facade.cohort()?.id : undefined,
  );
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
  readonly query = computed<CourseAiQuery | undefined>(() =>
    this.cohortId()
      ? {
          cohortId: this.cohortId()!,
          ...this.range(),
          includeNonAi: false,
          granularity: 'day' as const,
        }
      : undefined,
  );
  readonly summary = this.service.summaryResource(this.query);
  readonly domains = this.service.domainsResource(this.query);
  readonly budget = this.service.budgetResource(this.cohortId);
  readonly assignments = this.service.studentsResource(this.cohortId);
  readonly roster = this.service.studentsRosterResource(this.cohortId);
  readonly analyticsError = computed(() => this.summary.error() ?? this.domains.error());
  readonly studentError = computed(() => this.assignments.error() ?? this.roster.error());
  readonly studentLoading = computed(() => this.assignments.isLoading() || this.roster.isLoading());
  readonly analyticsLoading = computed(() => this.summary.isLoading() || this.domains.isLoading());
  readonly canAssign = computed(
    () =>
      this.canWrite() &&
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
    if (change.count > 500) return this.t('tooMany');
    return change.delta > this.units(this.budget.value()?.availableUsd ?? '0')
      ? this.t('insufficient')
      : '';
  });
  readonly skeletonRows = Array.from({ length: 10 }, (_, index) => index);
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
  readonly saving = signal(false);
  readonly saved = signal('');
  readonly allRows = computed<Row[]>(() => {
    if (this.studentError() || this.studentLoading()) return [];
    const allocations = new Map(
      (this.assignments.value()?.items ?? []).map(row => [row.studentId, row]),
    );
    return (this.roster.value()?.content ?? []).map(student => {
      const allocation = allocations.get(student.userId);
      return {
        id: student.userId,
        name: student.fullName ?? [student.firstName, student.lastName].join(' '),
        active: student.status === 'ACTIVE' || student.status === 'VALIDATED',
        allocated: allocation?.allocatedUsd ?? null,
        consumed: allocation?.consumedUsd ?? null,
        remaining: allocation?.remainingUsd ?? null,
      };
    });
  });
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
  readonly rows = computed(() => {
    const keys = ['allocated', 'consumed', 'remaining'] as const;
    const ranks = new Map<SortKey, Map<string, number>>();
    for (const key of keys) {
      const values = [
        ...new Set(
          this.allRows()
            .map(row => row[key])
            .filter((value): value is string => value !== null),
        ),
      ];
      values.sort((left, right) =>
        this.units(left) < this.units(right) ? -1 : this.units(left) > this.units(right) ? 1 : 0,
      );
      ranks.set(key, new Map(values.map((value, index) => [value, index])));
    }
    return this.filtered()
      .slice(this.page() * 10, this.page() * 10 + 10)
      .map(row => {
        const unknownRank = this.sort()?.direction === 'desc' ? -1 : Number.MAX_SAFE_INTEGER;
        return {
          ...row,
          displayAllocated: row.allocated,
          displayConsumed: row.consumed,
          displayRemaining: row.remaining,
          allocated:
            row.allocated === null ? unknownRank : ranks.get('allocated')!.get(row.allocated)!,
          consumed: row.consumed === null ? unknownRank : ranks.get('consumed')!.get(row.consumed)!,
          remaining:
            row.remaining === null ? unknownRank : ranks.get('remaining')!.get(row.remaining)!,
        };
      });
  });
  readonly columns = computed(() => [
    { key: 'name', header: this.t('student') },
    ...(['allocated', 'consumed', 'remaining'] as const).map(key => ({
      key,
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
      align: key === 'domain' || key === 'provider' ? ('left' as const) : ('right' as const),
    })),
  );
  readonly domainRows = computed(() =>
    this.domains.error() || this.domains.isLoading()
      ? []
      : (this.domains.value()?.items ?? []).map(row => ({
          domain: this.i18n.t(domainLabelKey(row.domain)),
          calls: row.calls,
          cost: this.money(row.costUsd),
        })),
  );
  readonly providerColumns = computed(() =>
    ['provider', 'cost'].map(key => ({
      key,
      header: this.t(key),
      align: key === 'domain' || key === 'provider' ? ('left' as const) : ('right' as const),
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
    const fingerprint = this.batchFingerprint(amount);
    const completed =
      this.topUpRun()?.fingerprint === fingerprint ? this.topUpRun()?.completed : undefined;
    const targets =
      edit.mode === 'single'
        ? this.allRows().filter(row => row.id === edit.id)
        : this.activeRows().filter(row => edit.mode !== 'add' || !completed?.has(row.id));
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
      this.saving.set(false);
      this.topUpRun.set(null);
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
  t(key: string, params?: Record<string, string | number>): string {
    return this.i18n.t(`courses.aiConsumption.${key}`, params);
  }
  money(value: string | null | undefined): string {
    return value == null ? this.t('unknown') : formatUsd(value, this.i18n.locale());
  }
  private units(value: string): bigint {
    const [whole, decimals = ''] = value.split('.');
    return BigInt(whole + decimals.slice(0, 8).padEnd(8, '0'));
  }
  deltaMoney(value: bigint): string {
    const sign = value < 0n ? '-' : '';
    const text = (value < 0n ? -value : value).toString().padStart(9, '0');
    return this.money(`${sign}${text.slice(0, -8)}.${text.slice(-8)}`);
  }
  applyRange(): void {
    this.rangeError.set(!!courseAiRangeError(this.from(), this.to()));
    if (this.rangeError()) {
      afterNextRender(
        () => this.fromControl()?.nativeElement.querySelector<HTMLInputElement>('input')?.focus(),
        { injector: this.injector },
      );
      return;
    }
    this.range.set({ from: this.from(), to: this.to() });
  }
  onSort(event: { key: string; direction: 'asc' | 'desc' }): void {
    if (!['allocated', 'consumed', 'remaining'].includes(event.key)) return;
    const key = event.key as SortKey;
    const direction =
      this.sort()?.key === key && this.sort()?.direction === 'desc' ? 'asc' : 'desc';
    this.sort.set({ key, direction });
    this.page.set(0);
    this.table()?.sortKey.set(key);
    this.table()?.sortDir.set(direction);
  }
  edit(mode: 'single' | 'replace' | 'add', id?: string): void {
    if (!this.aiEnabled() || !this.canAssign() || this.saving()) return;
    const row = this.allRows().find(item => item.id === id);
    if (mode === 'single' && !row?.active) return;
    this.submitted.set(false);
    this.editing.set({ mode, id, name: row?.name });
    this.amount.set(mode === 'single' ? (row?.allocated ?? '') : '');
    this.formError.set('');
    this.saved.set('');
  }
  changePage(page: number): void {
    this.page.set(page);
    afterNextRender(
      () => {
        this.heading()?.nativeElement.focus();
        void this.announcer.announce(
          this.t('pageAnnouncement', {
            first: page * 10 + 1,
            last: Math.min((page + 1) * 10, this.filtered().length),
            total: this.filtered().length,
          }),
        );
      },
      { injector: this.injector },
    );
  }
  retryBudget(): void {
    this.budget.reload();
  }
  retryAnalytics(): void {
    this.summary.reload();
    this.domains.reload();
  }
  retryStudents(): void {
    this.assignments.reload();
    this.roster.reload();
  }
  isDenied(error: unknown): boolean {
    return (
      (error instanceof HttpErrorResponse
        ? error.status
        : error instanceof ApiError
          ? error.problem.status
          : 0) === 403
    );
  }
  describeError(error: unknown): string {
    const status =
      error instanceof HttpErrorResponse
        ? error.status
        : error instanceof ApiError
          ? error.problem.status
          : 0;
    return this.t(
      status === 403
        ? 'denied'
        : status === 409
          ? 'insufficient'
          : status === 422
            ? 'minimum'
            : 'unavailable',
    );
  }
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
  private batchFingerprint(amount: string): string {
    return JSON.stringify({
      cohort: this.cohortId(),
      amount,
      ids: this.activeRows()
        .map(row => row.id)
        .sort(),
    });
  }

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
    this.saving.set(true);
    this.formError.set('');
    if (edit.mode === 'add') {
      const fingerprint = this.batchFingerprint(change.amount);
      const previous = this.topUpRun();
      const run: TopUpRun =
        previous?.fingerprint === fingerprint
          ? previous
          : {
              fingerprint,
              keys: new Map(ids.map(id => [id, crypto.randomUUID()])),
              completed: new Set<string>(),
            };
      this.topUpRun.set(run);
      const commands = ids
        .filter(id => !run.completed.has(id))
        .map(studentId => ({ studentId, key: run.keys.get(studentId)! }));
      this.service
        .topUpAll(cohort, commands, change.amount, this.t('topUpReason'))
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: results => {
            if (this.cohortGeneration !== generation || this.cohortId() !== cohort) return;
            const completed = new Set(run.completed);
            for (const result of results) if (result.success) completed.add(result.studentId);
            this.saving.set(false);
            if (completed.size === ids.length) {
              this.topUpRun.set(null);
              this.editing.set(null);
              this.saved.set(this.t('success', { count: ids.length }));
            } else {
              this.topUpRun.set({ ...run, completed });
              this.formError.set(
                this.t('partial', { success: completed.size, failed: ids.length - completed.size }),
              );
            }
            this.retryBudget();
            this.retryStudents();
          },
          error: () => {
            if (this.cohortGeneration !== generation) return;
            this.saving.set(false);
            this.formError.set(this.t('failed'));
          },
        });
      return;
    }
    const key = this.keys.keyFor({ cohort, ids, amount: change.amount, mode: edit.mode });
    const operation =
      edit.mode === 'single'
        ? this.service.assign(cohort, ids[0], change.amount, key)
        : this.service.assignBulk(cohort, ids, change.amount, key);
    operation.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (this.cohortGeneration !== generation || this.cohortId() !== cohort) return;
        this.keys.reset();
        this.saving.set(false);
        this.editing.set(null);
        this.saved.set(this.t('success', { count: ids.length }));
        this.retryBudget();
        this.retryStudents();
      },
      error: (error: unknown) => {
        if (this.cohortGeneration !== generation) return;
        this.saving.set(false);
        this.formError.set(this.describeError(error));
      },
    });
  }
}
