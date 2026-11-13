import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  EnvironmentInjector,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, finalize, map, tap, type Observable } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericConfirmModal,
  GenericDateTimeField,
  GenericEmptyState,
  GenericInput,
  GenericNavTabs,
  GenericSkeleton,
  GenericSelect,
  GenericTable,
  GenericTableCell,
  GenericSegmented,
  GenericSegmentedOption,
  GenericTextarea,
  type GenericNavTabItem,
  type GenericTableAction,
  type GenericTableColumn,
  type GenericTablePaginationLabels,
  type GenericTableRow,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { BackLinkComponent } from '../../../../../../shared/ui/back-link/back-link.component';
import {
  AdminCourseCatalogService,
  type CourseCatalogEntry,
} from '../../../../data-access/admin-course-catalog.service';
import { GLOBAL_SCOPE } from '../../../09-llm-providers/data-access/llm-provider.models';
import {
  COURSE_FUNCTIONS,
  FUNCTIONS,
  SCHEDULED_MODES,
  type CourseFunctionPolicy,
  type FunctionMode,
  type FunctionPolicy,
  type FunctionPolicyChange,
  type FunctionPolicyImpact,
  type LlmFunction,
} from '../../data-access/function-models.models';
import { FunctionModelsService } from '../../data-access/function-models.service';
import {
  cardBadge,
  shortDate,
  summarizePolicy,
} from '../../ui/llm-function-card/llm-function-policy-summary';
import { LlmFunctionPolicyComponent } from '../../ui/llm-function-card/llm-function-policy.component';
import type { PolicyChangeConfirmer } from '../../ui/llm-function-card/llm-function-policy.component';
import { openFunctionPolicyImpactDialog } from '../../ui/function-policy-impact-dialog/function-policy-impact-dialog.component';
import { LlmFunctionsPanelComponent } from '../llm-functions-panel/llm-functions-panel.component';

type CourseFilter = 'all' | 'overrides' | 'inherits';
const MODES: readonly FunctionMode[] = ['ORGANIZATION', 'TEACHER_KEY_ONLY', 'OFF'];
const MAX_BULK_COURSES = 200;

@Component({
  selector: 'app-llm-function-page',
  imports: [
    DatePipe,
    GenericBadge,
    BackLinkComponent,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericConfirmModal,
    GenericDateTimeField,
    GenericEmptyState,
    GenericInput,
    GenericNavTabs,
    GenericSkeleton,
    GenericSelect,
    GenericTable,
    GenericTableCell,
    GenericSegmented,
    GenericTextarea,
    LlmFunctionPolicyComponent,
    LlmFunctionsPanelComponent,
    TPipe,
  ],
  templateUrl: './llm-function-page.component.html',
  styleUrl: './llm-function-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmFunctionPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly catalog = inject(AdminCourseCatalogService);
  private readonly models = inject(FunctionModelsService);
  private readonly environment = inject(EnvironmentInjector);
  private readonly appRef = inject(ApplicationRef);
  private readonly destroyRef = inject(DestroyRef);
  readonly scope = GLOBAL_SCOPE;
  private readonly policyEditor = viewChild(LlmFunctionPolicyComponent);
  readonly functionKey = signal<LlmFunction>('TUTOR');
  readonly activeTab = signal('models');
  readonly query = signal('');
  readonly filter = signal<CourseFilter>('all');
  readonly selected = signal<string[]>([]);
  readonly page = signal(0);
  readonly pageSize = signal(10);
  readonly bulkMode = signal<FunctionMode>('ORGANIZATION');
  readonly reason = signal('');
  readonly effectiveAt = signal('');
  readonly removalEffectiveAt = signal('');
  readonly removalChoice = signal<'now' | 'default' | 'scheduled'>('default');
  readonly error = signal('');
  readonly notice = signal('');
  readonly saving = signal(false);
  readonly confirming = signal<'apply' | 'remove' | null>(null);
  readonly singleEdit = signal(false);
  readonly singleRemoval = signal(false);
  readonly impact = signal<FunctionPolicyImpact | null>(null);
  readonly acknowledgeDependents = signal(false);
  readonly policy = this.models.policiesResource(() => true);
  readonly exceptions = this.models.coursePoliciesResource(
    () => this.functionKey(),
    () => this.activeTab() === 'courses' || this.activeTab() === 'history',
  );
  readonly history = this.models.policyHistoryResource(
    () => this.functionKey(),
    () => this.activeTab() === 'history',
  );
  readonly historyCourseId = signal('');
  readonly courseHistory = this.models.policyHistoryResource(
    () => this.functionKey(),
    () => this.activeTab() === 'history' && !!this.historyCourseId(),
    () => this.historyCourseId(),
  );
  readonly historyCourseOptions = computed<GenericSelectOption[]>(() => [
    { value: '', label: this.i18n.t('admin.llm.functionPage.historyAllCourses') },
    ...this.catalog.entries().map(course => ({
      value: course.id,
      label: course.name || this.i18n.t('admin.courseCatalog.unnamed'),
    })),
  ]);
  readonly historyCourseName = computed(
    () =>
      this.catalog.entries().find(course => course.id === this.historyCourseId())?.name ??
      this.i18n.t('admin.courseCatalog.unnamed'),
  );
  readonly tabItems = computed<GenericNavTabItem[]>(() => {
    const key = this.functionKey();
    const base = `/admin/llm/models/${key.toLowerCase()}`;
    const items: GenericNavTabItem[] = [
      {
        id: 'models',
        label: this.i18n.t('admin.llm.functionPage.tabs.models'),
        href: `${base}?tab=models`,
        link: base,
        queryParams: { tab: 'models' },
      },
      {
        id: 'policy',
        label: this.i18n.t('admin.llm.functionPage.tabs.policy'),
        href: `${base}?tab=policy`,
        link: base,
        queryParams: { tab: 'policy' },
      },
    ];
    if (key !== 'AGENT' && COURSE_FUNCTIONS.some(item => item.key === key))
      items.push({
        id: 'courses',
        label: this.i18n.t('admin.llm.functionPage.tabs.courses'),
        href: `${base}?tab=courses`,
        link: base,
        queryParams: { tab: 'courses' },
      });
    items.push({
      id: 'history',
      label: this.i18n.t('admin.llm.functionPage.tabs.history'),
      href: `${base}?tab=history`,
      link: base,
      queryParams: { tab: 'history' },
    });
    return items;
  });
  readonly functionName = computed(() =>
    this.i18n.t(`admin.llm.functions.${this.functionKey()}.name`),
  );
  readonly modeBadge = computed(() =>
    this.functionKey() === 'AGENT'
      ? this.i18n.t('admin.llm.functions.inheritsTutor')
      : this.i18n.t(`admin.llm.policy.short.${this.organizationMode()}`),
  );
  readonly policyOfFunction = computed<FunctionPolicy | null>(
    () => this.policy.value().find(item => item.function === this.functionKey()) ?? null,
  );
  readonly organizationMode = computed(() => this.policyOfFunction()?.mode ?? 'ORGANIZATION');
  readonly courseRows = computed<GenericTableRow[]>(() => {
    const overrides = new Map(this.exceptions.value().map(item => [item.courseId, item]));
    const query = this.query().trim().toLocaleLowerCase();
    return this.catalog
      .entries()
      .filter(course => {
        const exception = overrides.has(course.id);
        const modeMatch =
          this.filter() === 'all' || (this.filter() === 'overrides' ? exception : !exception);
        return modeMatch && (!query || course.name.toLocaleLowerCase().includes(query));
      })
      .map(course => this.courseRow(course, overrides.get(course.id)));
  });
  readonly columns = computed<GenericTableColumn[]>(() => [
    {
      key: 'course',
      header: this.i18n.t('admin.llm.functionPage.course'),
      sortable: true,
    },
    {
      key: 'effectiveMode',
      header: this.i18n.t('admin.llm.functionPage.effectiveMode'),
      sortable: true,
    },
  ]);
  readonly paginationLabels = computed<GenericTablePaginationLabels>(() => ({
    noun: this.i18n.t('admin.llm.functionPage.pagination.noun'),
    showingLabel: this.i18n.t('admin.llm.functionPage.pagination.showing'),
    ofLabel: this.i18n.t('admin.llm.functionPage.pagination.of'),
    pageSizeLabel: this.i18n.t('admin.llm.functionPage.pagination.pageSize'),
    navLabel: this.i18n.t('admin.llm.functionPage.pagination.nav'),
    previousLabel: this.i18n.t('admin.llm.functionPage.pagination.previous'),
    nextLabel: this.i18n.t('admin.llm.functionPage.pagination.next'),
    pageLabel: this.i18n.t('admin.llm.functionPage.pagination.page'),
  }));
  readonly filterOptions = computed<GenericSegmentedOption[]>(() => [
    { value: 'all', label: this.i18n.t('admin.llm.functionPage.filters.all') },
    { value: 'overrides', label: this.i18n.t('admin.llm.functionPage.filters.overrides') },
    { value: 'inherits', label: this.i18n.t('admin.llm.functionPage.filters.inherits') },
  ]);
  readonly modeOptions = computed<GenericSegmentedOption[]>(() =>
    MODES.map(mode => ({ value: mode, label: this.i18n.t(`admin.llm.policy.short.${mode}`) })),
  );
  readonly removalNeedsDate = computed(
    () => this.selectedExceptions().length > 0 && SCHEDULED_MODES.includes(this.organizationMode()),
  );
  readonly removalEffectiveOptions = computed<GenericSegmentedOption[]>(() => [
    { value: 'now', label: this.i18n.t('admin.llm.policy.effectiveAt.now') },
    { value: 'default', label: this.i18n.t('admin.llm.policy.effectiveAt.default') },
    { value: 'scheduled', label: this.i18n.t('admin.llm.policy.effectiveAt.scheduled') },
  ]);
  readonly applyNeedsDate = computed(() => SCHEDULED_MODES.includes(this.bulkMode()));
  readonly applyNeedsAcknowledge = computed(
    () =>
      this.functionKey() === 'MODERATOR' &&
      this.bulkMode() !== 'ORGANIZATION' &&
      !!(this.impact()?.dependentFunctions?.length ?? this.impact()?.coursesWithoutTutor),
  );
  readonly removalNeedsAcknowledge = computed(
    () => this.functionKey() === 'MODERATOR' && this.organizationMode() !== 'ORGANIZATION',
  );
  readonly needsAcknowledge = computed(() =>
    this.confirming() === 'apply' ? this.applyNeedsAcknowledge() : this.removalNeedsAcknowledge(),
  );
  readonly rowActions = computed<GenericTableAction[]>(() => [
    { id: 'edit', label: this.i18n.t('admin.llm.functionPage.edit') },
    { id: 'remove', label: this.i18n.t('admin.llm.functionPage.remove') },
  ]);
  readonly confirmPolicyChange: PolicyChangeConfirmer = (fn, mode) =>
    openFunctionPolicyImpactDialog({ function: fn, mode }, this.environment, this.appRef).pipe(
      map(result => ({
        confirmed: result.confirmed,
        acknowledgeDependents: result.acknowledgeDependents,
      })),
    );
  readonly selectedCount = computed(() => this.selected().length);
  readonly selectedExceptions = computed(() =>
    this.selected().filter(id => this.exceptions.value().some(item => item.courseId === id)),
  );
  readonly currentPolicyForEditor = computed(() => this.policyOfFunction());

  constructor() {
    this.catalog.explainFailuresWhileOnDisplay(this.destroyRef);
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const raw = params.get('function')?.toUpperCase().replaceAll('-', '_');
      const match = FUNCTIONS.find(item => item.key === raw);
      if (!match) {
        void this.router.navigate(['/admin/llm/models'], { replaceUrl: true });
        return;
      }
      if (match.key !== this.functionKey()) {
        this.selected.set([]);
        this.filter.set('all');
        this.query.set('');
        this.page.set(0);
        this.confirming.set(null);
        this.error.set('');
        this.notice.set('');
      }
      this.functionKey.set(match.key);
      this.historyCourseId.set('');
    });
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const tab = params.get('tab') ?? 'models';
      const activeTab =
        ['models', 'policy', 'courses', 'history'].includes(tab) &&
        !(tab === 'courses' && !this.tabItems().some(item => item.id === 'courses'))
          ? tab
          : 'models';
      this.activeTab.set(activeTab);
      if (activeTab === 'courses' || activeTab === 'history') this.catalog.ensureLoaded();
    });
  }

  setSelected(ids: string[]): void {
    this.singleEdit.set(false);
    this.singleRemoval.set(false);
    this.selected.set(ids);
  }
  setPage(value: number): void {
    this.page.set(value);
  }
  setPageSize(value: number): void {
    this.pageSize.set(value);
  }
  clearCourseFilters(): void {
    this.query.set('');
    this.filter.set('all');
    this.page.set(0);
  }
  setFilter(value: string | number | boolean): void {
    this.filter.set(value as CourseFilter);
    this.page.set(0);
  }
  setMode(value: string | number | boolean): void {
    this.bulkMode.set(value as FunctionMode);
    this.impact.set(null);
  }
  setRemovalChoice(value: string | number | boolean): void {
    if (value === 'now' || value === 'default' || value === 'scheduled')
      this.removalChoice.set(value);
  }
  onRowAction(event: { row: GenericTableRow; action: GenericTableAction }): void {
    const id = String(event.row['id'] ?? '');
    if (!id) return;
    if (event.action.id === 'remove' && !event.row['hasException']) {
      this.notice.set(this.i18n.t('admin.llm.functionPage.noExceptionToRemove'));
      return;
    }
    this.notice.set('');
    this.selected.set([id]);
    if (event.action.id === 'edit') {
      this.singleEdit.set(true);
      this.singleRemoval.set(false);
      this.bulkMode.set(String(event.row['mode']) as FunctionMode);
      this.reason.set('');
      this.effectiveAt.set('');
    } else {
      this.singleEdit.set(false);
      this.singleRemoval.set(true);
      this.reason.set('');
      this.removalEffectiveAt.set('');
    }
  }
  saveOrganizationPolicy(): void {
    this.policyEditor()?.save();
  }
  policyDirty(): boolean {
    return this.policyEditor()?.dirty() ?? false;
  }
  minEffectiveAt(): string {
    const now = new Date();
    const pad = (value: number): string => String(value).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }
  requestApply(): void {
    const ids = this.selected();
    if (ids.length > MAX_BULK_COURSES) {
      this.error.set(
        this.i18n.t('admin.llm.functionPage.errors.selectionLimit', { count: MAX_BULK_COURSES }),
      );
      return;
    }
    if (!ids.length || !this.reason().trim() || (this.applyNeedsDate() && !this.effectiveAt())) {
      this.error.set(this.i18n.t('admin.llm.functionPage.reasonRequired'));
      return;
    }
    this.error.set('');
    this.notice.set('');
    this.saving.set(true);
    const impactRequest =
      this.singleEdit() && ids.length === 1
        ? this.models.coursePolicyImpact(this.functionKey(), ids[0], this.bulkMode())
        : this.models.bulkCoursePolicyImpact(this.functionKey(), ids, this.bulkMode());
    impactRequest
      .pipe(
        tap(impact => {
          this.impact.set(impact);
          this.acknowledgeDependents.set(false);
          this.confirming.set('apply');
        }),
        catchError(error => {
          this.showRequestError(error);
          return EMPTY;
        }),
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
  requestRemoval(): void {
    if (this.selectedExceptions().length > MAX_BULK_COURSES) {
      this.error.set(
        this.i18n.t('admin.llm.functionPage.errors.selectionLimit', { count: MAX_BULK_COURSES }),
      );
      return;
    }
    if (
      !this.selectedExceptions().length ||
      !this.reason().trim() ||
      (this.removalNeedsDate() &&
        this.removalChoice() === 'scheduled' &&
        !this.removalEffectiveAt())
    ) {
      this.error.set(this.i18n.t('admin.llm.functionPage.reasonRequired'));
      return;
    }
    this.error.set('');
    this.notice.set('');
    this.confirming.set('remove');
  }
  confirmBulk(): void {
    const action = this.confirming();
    if (!action) return;
    const selected = action === 'remove' ? this.selectedExceptions() : this.selected();
    const versions = Object.fromEntries(
      this.exceptions
        .value()
        .filter(item => selected.includes(item.courseId))
        .map(item => [item.courseId, item.version]),
    );
    this.saving.set(true);
    const id = selected[0];
    const exception = this.exceptions.value().find(item => item.courseId === id);
    const change = this.policyChangeBody();
    const effectiveAt = this.removalNeedsDate()
      ? this.removalChoice() === 'now'
        ? new Date().toISOString()
        : this.removalChoice() === 'scheduled'
          ? new Date(this.removalEffectiveAt()).toISOString()
          : undefined
      : undefined;
    let operation: Observable<void>;
    if (action === 'apply' && this.singleEdit() && selected.length === 1) {
      operation = this.models
        .saveCoursePolicy(
          this.functionKey(),
          id,
          { ...change, version: exception?.version ?? 0 },
          crypto.randomUUID(),
        )
        .pipe(map(() => undefined));
    } else if (action === 'apply') {
      operation = this.models
        .saveCoursePolicies(
          this.functionKey(),
          { ...change, courseIds: selected, versions },
          crypto.randomUUID(),
        )
        .pipe(map(() => undefined));
    } else if (this.singleRemoval() && this.selected().length === 1) {
      operation = this.models
        .removeCoursePolicy(this.functionKey(), id, {
          reason: this.reason().trim(),
          effectiveAt,
          ...(this.acknowledgeDependents() ? { acknowledgeDependents: true } : {}),
          version: exception?.version ?? 0,
        })
        .pipe(map(() => undefined));
    } else {
      operation = this.models
        .removeCoursePolicies(
          this.functionKey(),
          {
            courseIds: selected,
            reason: this.reason().trim(),
            effectiveAt,
            ...(this.acknowledgeDependents() ? { acknowledgeDependents: true } : {}),
            versions,
          },
          crypto.randomUUID(),
        )
        .pipe(map(() => undefined));
    }
    operation
      .pipe(
        tap(() => {
          this.confirming.set(null);
          this.selected.set([]);
          this.singleEdit.set(false);
          this.singleRemoval.set(false);
          this.notice.set(
            this.i18n.t(
              action === 'apply'
                ? 'admin.llm.functionPage.saved'
                : 'admin.llm.functionPage.removed',
            ),
          );
          this.exceptions.reload();
        }),
        catchError(error => {
          this.showRequestError(error);
          return EMPTY;
        }),
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
  private showRequestError(error: unknown): void {
    if (error instanceof HttpErrorResponse && error.status === 422) {
      const payload: unknown = error.error;
      const detail =
        typeof payload === 'object' && payload !== null && 'detail' in payload
          ? payload.detail
          : null;
      this.error.set(
        typeof detail === 'string' ? detail : this.i18n.t('admin.llm.functionPage.errors.generic'),
      );
    } else if (error instanceof HttpErrorResponse && error.status === 409) {
      this.error.set(
        this.i18n.t('admin.llm.functionPage.errors.conflict', { courses: this.courseNames(error) }),
      );
      this.exceptions.reload();
    } else if (error instanceof HttpErrorResponse && error.status === 404) {
      this.error.set(
        this.i18n.t('admin.llm.functionPage.errors.coursesMissing', {
          courses: this.courseNames(error),
        }),
      );
      this.exceptions.reload();
    } else this.error.set(this.i18n.t('admin.llm.functionPage.errors.generic'));
  }
  private policyChangeBody(): FunctionPolicyChange {
    const policy = this.policyOfFunction();
    return {
      mode: this.bulkMode(),
      reason: this.reason().trim(),
      effectiveAt: this.applyNeedsDate() ? new Date(this.effectiveAt()).toISOString() : null,
      fallbackToOrganization: policy?.fallbackToOrganization ?? true,
      fallbackCapUsd: policy?.fallbackCapUsd ?? null,
      fallbackCapPeriod: policy?.fallbackCapPeriod ?? null,
      aiHoldHours: policy?.aiHoldHours ?? 72,
      ...(this.acknowledgeDependents() ? { acknowledgeDependents: true } : {}),
    };
  }
  private courseNames(error: HttpErrorResponse): string {
    const details = error.error as {
      course_ids?: unknown;
      courseIds?: unknown;
      extensions?: { course_ids?: unknown; courseIds?: unknown };
    } | null;
    const raw =
      details?.courseIds ??
      details?.course_ids ??
      details?.extensions?.courseIds ??
      details?.extensions?.course_ids;
    if (!Array.isArray(raw))
      return this.selected()
        .map(id => this.catalog.entries().find(course => course.id === id)?.name ?? id)
        .join(', ');
    return raw
      .map(
        id => this.catalog.entries().find(course => course.id === String(id))?.name ?? String(id),
      )
      .join(', ');
  }
  private courseRow(
    course: CourseCatalogEntry,
    exception: CourseFunctionPolicy | undefined,
  ): GenericTableRow {
    const mode = exception?.mode ?? this.organizationMode();
    const badge = cardBadge(
      summarizePolicy(
        exception
          ? { ...exception, function: this.functionKey(), isDefault: false }
          : this.policyOfFunction(),
      ),
      (key, params) => this.i18n.t(key, params),
    );
    const pending = exception?.pendingRemoval
      ? this.i18n.t('admin.llm.functionPage.scheduledRemoval', {
          date: exception.pendingEffectiveAt ? shortDate(exception.pendingEffectiveAt) : '',
        })
      : (badge.pendingChip ?? '');
    const modeText = exception
      ? badge.text
      : `${this.i18n.t('admin.llm.functionPage.inherits')}: ${this.i18n.t(`admin.llm.policy.short.${mode}`)}`;
    return {
      id: course.id,
      course: course.name || this.i18n.t('admin.courseCatalog.unnamed'),
      effectiveMode: [modeText, pending].filter(Boolean).join(' · '),
      mode,
      hasException: !!exception,
    };
  }
}
