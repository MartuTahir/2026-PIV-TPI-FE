import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  EnvironmentInjector,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, finalize, map, of, tap, type Observable } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCheckbox,
  GenericConfirmModal,
  GenericDateTimeField,
  GenericModal,
  GenericEmptyState,
  GenericInput,
  GenericNavTabs,
  GenericPagination,
  GenericSkeleton,
  GenericSelect,
  GenericTable,
  GenericTableCell,
  GenericSegmented,
  GenericSegmentedOption,
  GenericTextarea,
  type GenericNavTabItem,
  type GenericTableColumn,
  type GenericTableRow,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import type { LeaveConfirmable } from '../../../../../../core/guards/unsaved-changes.guard';
import { BreadcrumbService } from '../../../../../../core/layout/breadcrumb/breadcrumb.service';
import { PageComponent } from '../../../../../../core/layout/page/page.component';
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
  type FunctionPolicy,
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
import { FunctionPolicyImpactComponent } from '../../ui/function-policy-impact/function-policy-impact.component';
import { openFunctionPolicyImpactDialog } from '../../ui/function-policy-impact-dialog/function-policy-impact-dialog.component';
import { LlmFunctionsPanelComponent } from '../llm-functions-panel/llm-functions-panel.component';

const MAX_BULK_COURSES = 200;
const PAGE_SIZE = 10;
/** Anchor of the exceptions section: the summary link and the old courses URLs scroll to it. */
export const COURSE_EXCEPTIONS_ID = 'course-exceptions';

/** One tile of the summary of the Configuración tab. */
interface SummaryTile {
  readonly id: 'model' | 'credential' | 'limit' | 'courses';
  readonly label: string;
  readonly value: string;
  readonly total?: string;
  readonly detail?: string;
  readonly muted?: boolean;
  /** The editor holds a change of this row that is not saved yet. */
  readonly unsaved?: boolean;
  /** A saved change that takes effect later, in the warning colour. */
  readonly pending?: string;
}

@Component({
  selector: 'app-llm-function-page',
  imports: [
    DatePipe,
    RouterLink,
    NgTemplateOutlet,
    GenericBadge,
    PageComponent,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCheckbox,
    GenericConfirmModal,
    GenericDateTimeField,
    GenericEmptyState,
    GenericInput,
    GenericModal,
    GenericNavTabs,
    GenericPagination,
    GenericSkeleton,
    GenericSelect,
    GenericTable,
    GenericTableCell,
    GenericSegmented,
    GenericTextarea,
    OverlayFocusDirective,
    FunctionPolicyImpactComponent,
    LlmFunctionPolicyComponent,
    LlmFunctionsPanelComponent,
    TPipe,
  ],
  templateUrl: './llm-function-page.component.html',
  styleUrl: './llm-function-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmFunctionPageComponent implements LeaveConfirmable {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  protected readonly catalog = inject(AdminCourseCatalogService);
  private readonly models = inject(FunctionModelsService);
  private readonly environment = inject(EnvironmentInjector);
  private readonly appRef = inject(ApplicationRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly breadcrumbs = inject(BreadcrumbService);
  readonly scope = GLOBAL_SCOPE;
  private readonly policyEditor = viewChild<LlmFunctionPolicyComponent>('policyEditor');
  private readonly modelPanel = viewChild(LlmFunctionsPanelComponent);
  private readonly impact = viewChild(FunctionPolicyImpactComponent);
  private readonly exceptionsSection = viewChild('exceptionsSection', { read: ElementRef });
  private readonly pendingScroll = signal(false);
  protected readonly applyEditor = viewChild<LlmFunctionPolicyComponent>('applyEditor');
  readonly functionKey = signal<LlmFunction>('TUTOR');
  readonly activeTab = signal('settings');
  readonly query = signal('');
  /** Courses ticked in the first step of the "Personalizar cursos" dialog. */
  readonly pickSelected = signal<string[]>([]);
  readonly pickQuery = signal('');
  readonly pickPage = signal(0);
  /** The first step (choosing courses) of the customize dialog is showing. */
  readonly pickOpen = signal(false);
  /** The policy form was reached from the picker, so it can go back to it. */
  readonly fromPicker = signal(false);
  readonly page = signal(0);
  readonly pageSize = signal(PAGE_SIZE);
  /** Courses whose own rule the open dialog edits (one) or sets (several); null when closed. */
  readonly applyIds = signal<string[] | null>(null);
  /** Courses the open dialog takes the own rule from; null when closed. */
  readonly removeIds = signal<string[] | null>(null);
  readonly reason = signal('');
  readonly removalEffectiveAt = signal('');
  readonly removalChoice = signal<'now' | 'default' | 'scheduled'>('default');
  readonly error = signal('');
  readonly notice = signal('');
  readonly saving = signal(false);
  readonly acknowledgeDependents = signal(false);
  readonly policy = this.models.policiesResource(() => true);
  /** Only the functions with course overrides have the exceptions section (never the Agent). */
  readonly hasCourseSection = computed(
    () =>
      this.functionKey() !== 'AGENT' &&
      COURSE_FUNCTIONS.some(item => item.key === this.functionKey()),
  );
  readonly exceptions = this.models.coursePoliciesResource(
    () => this.functionKey(),
    () => this.hasCourseSection(),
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
        id: 'settings',
        label: this.i18n.t('admin.llm.functionPage.tabs.settings'),
        href: `${base}?tab=settings`,
        link: base,
        queryParams: { tab: 'settings' },
      },
    ];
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
  /** The mode of the organization rule, as the card says it, for the badge next to the title. */
  readonly headerBadge = computed(() =>
    this.functionKey() === 'AGENT'
      ? {
          tone: 'neutral' as const,
          text: this.i18n.t('admin.llm.functions.inheritsTutor'),
          pendingChip: null,
        }
      : this.modeBadgeOf(this.policyOfFunction()),
  );
  /**
   * The summary tiles: what is saved, read only. Each one has a main value and a muted detail; the
   * spending limit only exists for the teacher key with the organization fallback, so elsewhere it
   * says it does not apply instead of a misleading "no limit".
   */
  readonly summary = computed<SummaryTile[]>(() => {
    const key = this.functionKey();
    const t = (k: string, params?: Record<string, string | number>): string =>
      this.i18n.t(k, params);
    const follows = key === 'AGENT';
    const policy = summarizePolicy(this.policyOfFunction());
    const [model, ...provider] = (this.modelPanel()?.principalLabel() ?? '').split(' · ');
    const limitApplies = !follows && policy.mode === 'TEACHER_KEY_ONLY' && policy.fallback;
    const tiles: SummaryTile[] = [
      {
        id: 'model',
        label: t('admin.llm.functionPage.summary.model'),
        value: model || t('admin.llm.functions.none'),
        detail: provider.join(' · '),
      },
      // Live: the mode the editor holds, marked while it is not saved.
      {
        id: 'credential',
        label: t('admin.llm.functionPage.summary.credential'),
        value: follows
          ? t('admin.llm.functions.inheritsTutor')
          : t(`admin.llm.policy.segment.${this.policyMode()}`),
        unsaved: !follows && this.policyIsDirty() && this.policyEditor()?.mode() !== policy.mode,
        pending: (follows ? null : this.headerBadge().pendingChip) ?? undefined,
      },
      {
        id: 'limit',
        label: t('admin.llm.functionPage.summary.limit'),
        value: !limitApplies
          ? t('admin.llm.functionPage.summary.notApplicable')
          : policy.cap
            ? t('admin.llm.functionPage.summary.limitValue', { amount: policy.cap.amount })
            : t('admin.llm.functionPage.summary.noLimit'),
        detail: !limitApplies
          ? t('admin.llm.functionPage.summary.limitOnlyTeacher')
          : policy.cap
            ? t('admin.llm.functionPage.summary.limitPeriod', {
                period: t(`admin.llm.policy.period.${policy.cap.period}`),
              })
            : t('admin.llm.functionPage.summary.limitOfFallback'),
        muted: !limitApplies,
        unsaved: !follows && (this.policyEditor()?.limitDirty() ?? false),
      },
    ];
    if (this.hasCourseSection())
      tiles.push({
        id: 'courses',
        label: t('admin.llm.functionPage.summary.customCourses'),
        value: String(this.exceptions.value().length),
        total: t('admin.llm.functionPage.summary.courseTotal', {
          total: this.catalog.entries().length,
        }),
      });
    return tiles;
  });
  /** Every change of the Configuración tab, model first: the bar and the review list them. */
  readonly changes = computed(() => [
    ...(this.modelPanel()?.modelChanges() ?? []),
    ...(this.policyEditor()?.changes() ?? []),
  ]);
  readonly modelDirty = computed(() => this.modelPanel()?.modelDirty() ?? false);
  readonly policyIsDirty = computed(() => this.policyEditor()?.dirty() ?? false);
  /** What the teacher key (or a function turned off) adds, shown beside the summary, not in it. */
  readonly credentialLimits = computed(() => {
    const editor = this.policyEditor();
    return editor?.sideLimitsVisible() ? editor.sideLimits() : null;
  });
  /** The mode being edited (the stored one before the editor exists): the summary and the card name themselves after it. */
  readonly policyMode = computed(
    () => this.policyEditor()?.mode() ?? summarizePolicy(this.policyOfFunction()).mode,
  );
  readonly settingsDirty = computed(() => this.modelDirty() || this.policyIsDirty());
  readonly saveBlocked = computed(() => this.modelPanel()?.modelInvalid() ?? false);
  readonly barText = computed(() => {
    const changes = this.changes();
    const list = changes.map(change => change.label).join(', ');
    return this.i18n.t(
      changes.length === 1
        ? 'admin.llm.functionPage.saveBar.one'
        : 'admin.llm.functionPage.saveBar.many',
      { count: changes.length, list },
    );
  });
  /** The review dialog confirms once the impact is read and, if the change needs it, acknowledged. */
  readonly canConfirmReview = computed(
    () => !this.policyIsDirty() || (this.impact()?.canConfirm() ?? false),
  );
  readonly reviewOpen = signal(false);
  readonly reviewSaving = signal(false);
  readonly reviewError = signal('');
  readonly confirmingLeave = signal(false);
  private saveStep: 'idle' | 'model' | 'policy' = 'idle';
  private modelWasSaved = false;
  private leaveDecision: ((leave: boolean) => void) | null = null;
  readonly policyOfFunction = computed<FunctionPolicy | null>(
    () => this.policy.value().find(item => item.function === this.functionKey()) ?? null,
  );
  readonly organizationMode = computed(() => this.policyOfFunction()?.mode ?? 'ORGANIZATION');
  /** The courses with an own rule that pass the search. */
  readonly exceptionRows = computed<GenericTableRow[]>(() => {
    const overrides = new Map(this.exceptions.value().map(item => [item.courseId, item]));
    const query = this.query().trim().toLocaleLowerCase();
    return this.catalog
      .entries()
      .filter(course => {
        const text = `${course.name} ${this.periodOf(course)}`.toLocaleLowerCase();
        return overrides.has(course.id) && (!query || text.includes(query));
      })
      .map(course => this.courseRow(course, overrides.get(course.id)));
  });
  /** The rows of the current page: the pager lives above the table, so the table never moves it. */
  readonly courseRows = computed<GenericTableRow[]>(() => {
    const start = this.page() * this.pageSize();
    return this.exceptionRows().slice(start, start + this.pageSize());
  });
  readonly exceptionCount = computed(() => this.exceptions.value().length);
  /** The courses that follow the general configuration. */
  readonly otherCourses = computed(() =>
    Math.max(0, this.catalog.entries().length - this.exceptionCount()),
  );
  readonly showExceptionSearch = computed(() => this.exceptionCount() > this.pageSize());
  /** The courses the customize dialog can pick: those on the general configuration. */
  readonly pickCandidates = computed<GenericTableRow[]>(() => {
    const own = new Set(this.exceptions.value().map(item => item.courseId));
    const query = this.pickQuery().trim().toLocaleLowerCase();
    return this.catalog
      .entries()
      .filter(course => {
        const text = `${course.name} ${this.periodOf(course)}`.toLocaleLowerCase();
        return !own.has(course.id) && (!query || text.includes(query));
      })
      .map(course => ({
        id: course.id,
        course: course.name || this.i18n.t('admin.courseCatalog.unnamed'),
        detail: this.periodOf(course),
      }));
  });
  readonly pickRows = computed<GenericTableRow[]>(() => {
    const start = this.pickPage() * this.pageSize();
    return this.pickCandidates().slice(start, start + this.pageSize());
  });
  readonly pickColumns = computed<GenericTableColumn[]>(() => [
    { key: 'course', header: this.i18n.t('admin.llm.functionPage.course') },
  ]);
  /** The bar and the review say how many courses a change of the general configuration reaches. */
  readonly affectsLine = computed(() => {
    const count = this.otherCourses();
    if (!this.policyIsDirty() || !this.hasCourseSection() || count === 0) return '';
    return this.i18n.t(
      count === 1 ? 'admin.llm.functionPage.affectsOne' : 'admin.llm.functionPage.affects',
      { count },
    );
  });
  readonly dialogTitle = computed(() =>
    this.pickOpen() ? this.i18n.t('admin.llm.functionPage.customize.title') : this.applyTitle(),
  );
  readonly columns = computed<GenericTableColumn[]>(() => [
    { key: 'course', header: this.i18n.t('admin.llm.functionPage.course') },
    { key: 'effectiveMode', header: this.i18n.t('admin.llm.functionPage.effectiveMode') },
    {
      key: 'actions',
      header: this.i18n.t('admin.llm.functionPage.actions'),
      align: 'right',
    },
  ]);
  readonly removalTargets = computed(() =>
    (this.removeIds() ?? []).filter(id =>
      this.exceptions.value().some(item => item.courseId === id),
    ),
  );
  readonly removalNeedsDate = computed(
    () => this.removalTargets().length > 0 && SCHEDULED_MODES.includes(this.organizationMode()),
  );
  readonly removalEffectiveOptions = computed<GenericSegmentedOption[]>(() => [
    { value: 'now', label: this.i18n.t('admin.llm.policy.effectiveAt.now') },
    { value: 'default', label: this.i18n.t('admin.llm.policy.effectiveAt.default') },
    { value: 'scheduled', label: this.i18n.t('admin.llm.policy.effectiveAt.scheduled') },
  ]);
  readonly removalNeedsAcknowledge = computed(
    () => this.functionKey() === 'MODERATOR' && this.organizationMode() !== 'ORGANIZATION',
  );
  readonly removalSummary = computed(() =>
    this.i18n.t('admin.llm.functionPage.removeDialogOne', {
      course: this.courseName((this.removeIds() ?? [])[0] ?? ''),
    }),
  );
  readonly applyTitle = computed(() => {
    const ids = this.applyIds() ?? [];
    return ids.length === 1
      ? this.i18n.t('admin.llm.functionPage.applyTitleOne', { course: this.courseName(ids[0]) })
      : this.i18n.t('admin.llm.functionPage.applyTitleMany', { count: ids.length });
  });
  /** The own rule of the course being edited, or null when it has none or several are set. */
  readonly applyPolicy = computed<FunctionPolicy | null>(() => {
    const ids = this.applyIds() ?? [];
    const exception =
      ids.length === 1 ? this.exceptions.value().find(item => item.courseId === ids[0]) : undefined;
    return exception ? this.asPolicy(exception) : null;
  });
  readonly applyVersions = computed<Record<string, number>>(() =>
    Object.fromEntries(
      this.exceptions
        .value()
        .filter(item => (this.applyIds() ?? []).includes(item.courseId))
        .map(item => [item.courseId, item.version]),
    ),
  );
  readonly paginationLabels = computed(() => ({
    noun: this.i18n.t('admin.llm.functionPage.pagination.noun'),
    showingLabel: this.i18n.t('admin.llm.functionPage.pagination.showing'),
    ofLabel: this.i18n.t('admin.llm.functionPage.pagination.of'),
    navLabel: this.i18n.t('admin.llm.functionPage.pagination.nav'),
    previousLabel: this.i18n.t('admin.llm.functionPage.pagination.previous'),
    nextLabel: this.i18n.t('admin.llm.functionPage.pagination.next'),
    pageLabel: this.i18n.t('admin.llm.functionPage.pagination.page'),
  }));
  /** The impact dialog of the organization rule, of one course or of several. */
  readonly confirmPolicyChange: PolicyChangeConfirmer = (fn, mode, courseId, courseIds) =>
    openFunctionPolicyImpactDialog(
      { function: fn, mode, courseId, courseIds },
      this.environment,
      this.appRef,
    ).pipe(
      map(result => ({
        confirmed: result.confirmed,
        acknowledgeDependents: result.acknowledgeDependents,
      })),
    );
  /**
   * The settings editor does not open the impact dialog: the review dialog already showed the
   * impact and took the acknowledgement, so this only answers what was decided there.
   */
  readonly confirmFromReview: PolicyChangeConfirmer = () =>
    of({
      confirmed: true,
      acknowledgeDependents: this.impact()?.needsAcknowledge() ?? false,
    });
  /** Words for a failed save of the dialog: names the courses involved and refreshes the list. */
  readonly applyErrorText = (error: unknown): string => this.requestErrorText(error);
  readonly currentPolicyForEditor = computed(() => this.policyOfFunction());

  constructor() {
    this.catalog.explainFailuresWhileOnDisplay(this.destroyRef);
    this.breadcrumbs.bindPageCrumbs(() => [{ label: this.functionName() }]);
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const raw = params.get('function')?.toUpperCase().replaceAll('-', '_');
      const match = FUNCTIONS.find(item => item.key === raw);
      if (!match) {
        void this.router.navigate(['/admin/llm/models'], { replaceUrl: true });
        return;
      }
      if (match.key !== this.functionKey()) {
        this.pickSelected.set([]);
        this.pickOpen.set(false);
        this.fromPicker.set(false);
        this.query.set('');
        this.page.set(0);
        this.applyIds.set(null);
        this.removeIds.set(null);
        this.error.set('');
        this.notice.set('');
      }
      this.functionKey.set(match.key);
      this.historyCourseId.set('');
    });
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      // `models` and `policy` were two tabs before, and `courses` is now a section of the first
      // one: their old links land on Configuración (the courses one scrolls to its section).
      const tab = params.get('tab') ?? 'settings';
      this.activeTab.set(tab === 'history' ? 'history' : 'settings');
      if (tab === 'courses') this.pendingScroll.set(true);
      if (this.hasCourseSection()) this.catalog.ensureLoaded();
    });
    this.route.fragment.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(fragment => {
      if (fragment === COURSE_EXCEPTIONS_ID) this.pendingScroll.set(true);
    });
    effect(() => {
      const section = this.exceptionsSection();
      if (!this.pendingScroll() || !section || this.activeTab() !== 'settings') return;
      this.pendingScroll.set(false);
      this.scrollTo(section);
    });
  }

  /** The summary link: goes to the exceptions section without leaving the tab. */
  goToExceptions(event: Event): void {
    event.preventDefault();
    const section = this.exceptionsSection();
    if (section) this.scrollTo(section);
  }
  private scrollTo(section: ElementRef): void {
    const element = section.nativeElement as HTMLElement;
    element.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    element.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  }

  setPickSelected(ids: string[]): void {
    this.pickSelected.set(ids);
  }
  setPickQuery(value: string): void {
    this.pickQuery.set(value);
    this.pickPage.set(0);
  }
  setPage(value: number): void {
    this.page.set(value);
  }
  clearCourseFilters(): void {
    this.query.set('');
    this.page.set(0);
  }
  setRemovalChoice(value: string | number | boolean): void {
    if (value === 'now' || value === 'default' || value === 'scheduled')
      this.removalChoice.set(value);
  }
  setQuery(value: string): void {
    this.query.set(value);
    this.page.set(0);
  }
  onRowAction(id: string, action: 'edit' | 'remove'): void {
    if (action === 'remove') this.openRemoval(id);
    else this.openApply([id]);
  }
  /** "Descartar": both editors go back to what is stored. */
  discardSettings(): void {
    this.modelPanel()?.discardModel();
    this.policyEditor()?.resetForm();
    this.reviewError.set('');
  }
  openReview(): void {
    if (!this.settingsDirty() || this.saveBlocked()) return;
    this.reviewError.set('');
    this.reviewOpen.set(true);
  }
  closeReview(): void {
    if (this.reviewSaving()) return;
    this.reviewOpen.set(false);
    this.reviewError.set('');
  }
  /** Saves the model first, then the policy, each with its own logic and services. */
  confirmReview(): void {
    if (this.reviewSaving() || !this.canConfirmReview()) return;
    const editor = this.policyEditor();
    if (this.policyIsDirty() && editor) {
      editor.submitted.set(true);
      const errors = editor.errors();
      const first = errors.reason || errors.effectiveAt || errors.cap || errors.hold;
      if (first) {
        this.reviewError.set(first);
        return;
      }
    }
    this.reviewError.set('');
    this.modelWasSaved = false;
    this.reviewSaving.set(true);
    if (this.modelDirty()) {
      this.saveStep = 'model';
      this.modelPanel()?.saveModel();
    } else {
      this.savePolicyStep();
    }
  }
  onModelSaved(saved: boolean): void {
    if (this.saveStep !== 'model') return;
    if (!saved) {
      this.failSave(this.i18n.t('admin.llm.functionPage.errors.modelFailed'));
      return;
    }
    this.modelWasSaved = true;
    this.savePolicyStep();
  }
  onPolicySaveDone(saved: boolean): void {
    if (this.saveStep !== 'policy') return;
    if (saved) {
      this.finishSave();
      return;
    }
    const failure = this.policyEditor()?.failure() ?? '';
    this.failSave(
      this.modelWasSaved
        ? `${this.i18n.t('admin.llm.functionPage.errors.policyAfterModel')}${failure ? ` ${failure}` : ''}`
        : failure,
    );
  }
  private savePolicyStep(): void {
    const editor = this.policyEditor();
    if (!this.policyIsDirty() || !editor) {
      this.finishSave();
      return;
    }
    this.saveStep = 'policy';
    editor.save();
  }
  private finishSave(): void {
    this.saveStep = 'idle';
    this.reviewSaving.set(false);
    this.reviewOpen.set(false);
    this.notice.set(this.i18n.t('admin.llm.functionPage.savedSettings'));
  }
  private failSave(message: string): void {
    this.saveStep = 'idle';
    this.reviewSaving.set(false);
    this.reviewError.set(message);
  }
  /**
   * The leave guard: with unsaved edits, going to another page or another function asks first.
   * The tabs of this function share the edits, so another `?tab=` of the same path does not ask.
   */
  canLeave(targetUrl?: string): boolean | Promise<boolean> {
    if (!this.settingsDirty()) return true;
    if (targetUrl && this.pathOf(targetUrl) === this.pathOf(this.router.url)) return true;
    return new Promise<boolean>(resolve => {
      this.leaveDecision = resolve;
      this.confirmingLeave.set(true);
    });
  }
  private pathOf(url: string): string {
    return url.split(/[?#]/)[0];
  }
  answerLeave(leave: boolean): void {
    this.leaveDecision?.(leave);
    this.leaveDecision = null;
    this.confirmingLeave.set(false);
  }
  onLeaveOpenChange(open: boolean): void {
    // Esc or the backdrop: the same as staying.
    if (!open) queueMicrotask(() => this.answerLeave(false));
  }
  minEffectiveAt(): string {
    const now = new Date();
    const pad = (value: number): string => String(value).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }
  /** "Personalizar cursos": opens the dialog on its first step, choosing the courses. */
  openCustomize(): void {
    this.notice.set('');
    this.error.set('');
    this.pickSelected.set([]);
    this.pickQuery.set('');
    this.pickPage.set(0);
    this.applyIds.set(null);
    this.fromPicker.set(false);
    this.pickOpen.set(true);
  }
  /** Second step: the policy form for the courses picked. */
  pickNext(): void {
    const ids = this.pickSelected();
    if (!ids.length || !this.withinLimit(ids)) return;
    this.error.set('');
    this.fromPicker.set(true);
    this.pickOpen.set(false);
    this.applyIds.set(ids);
  }
  pickBack(): void {
    this.applyIds.set(null);
    this.pickOpen.set(true);
  }
  /** Opens the policy form, once, for these courses: one reason, one date, one confirmation. */
  openApply(ids: string[]): void {
    if (!this.withinLimit(ids)) return;
    this.notice.set('');
    this.error.set('');
    this.fromPicker.set(false);
    this.applyIds.set(ids);
  }
  closeApply(): void {
    this.applyIds.set(null);
    this.pickOpen.set(false);
    this.fromPicker.set(false);
    this.error.set('');
  }
  onApplySaved(saved: boolean): void {
    if (!saved) return;
    this.closeApply();
    this.pickSelected.set([]);
    this.notice.set(this.i18n.t('admin.llm.functionPage.saved'));
    this.exceptions.reload();
  }
  /** Opens the removal dialog: the course goes back to the general configuration. */
  openRemoval(id: string): void {
    this.notice.set('');
    this.error.set('');
    this.reason.set('');
    this.removalChoice.set('default');
    this.removalEffectiveAt.set('');
    this.acknowledgeDependents.set(false);
    this.removeIds.set([id]);
  }
  closeRemoval(): void {
    this.removeIds.set(null);
    this.error.set('');
  }
  confirmRemoval(): void {
    const selected = this.removalTargets();
    if (
      !selected.length ||
      !this.reason().trim() ||
      (this.removalNeedsDate() &&
        this.removalChoice() === 'scheduled' &&
        !this.removalEffectiveAt())
    ) {
      this.error.set(this.i18n.t('admin.llm.functionPage.reasonRequired'));
      return;
    }
    this.error.set('');
    const versions = Object.fromEntries(
      this.exceptions
        .value()
        .filter(item => selected.includes(item.courseId))
        .map(item => [item.courseId, item.version]),
    );
    const effectiveAt = this.removalNeedsDate()
      ? this.removalChoice() === 'now'
        ? new Date().toISOString()
        : this.removalChoice() === 'scheduled'
          ? new Date(this.removalEffectiveAt()).toISOString()
          : undefined
      : undefined;
    const acknowledge = this.acknowledgeDependents() ? { acknowledgeDependents: true } : {};
    const operation: Observable<unknown> = this.models.removeCoursePolicy(
      this.functionKey(),
      selected[0],
      {
        reason: this.reason().trim(),
        effectiveAt,
        ...acknowledge,
        version: versions[selected[0]] ?? 0,
      },
    );
    this.saving.set(true);
    operation
      .pipe(
        tap(() => {
          this.removeIds.set(null);
          this.notice.set(this.i18n.t('admin.llm.functionPage.removed'));
          this.exceptions.reload();
        }),
        catchError(error => {
          this.error.set(this.requestErrorText(error));
          return EMPTY;
        }),
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }
  private withinLimit(ids: string[]): boolean {
    if (ids.length <= MAX_BULK_COURSES) return true;
    this.error.set(
      this.i18n.t('admin.llm.functionPage.errors.selectionLimit', { count: MAX_BULK_COURSES }),
    );
    return false;
  }
  /** The words for a failed request; a stale list is reloaded so the next try starts from the truth. */
  requestErrorText(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 422) {
      const payload: unknown = error.error;
      const detail =
        typeof payload === 'object' && payload !== null && 'detail' in payload
          ? payload.detail
          : null;
      return typeof detail === 'string'
        ? detail
        : this.i18n.t('admin.llm.functionPage.errors.generic');
    }
    if (error instanceof HttpErrorResponse && error.status === 409) {
      this.exceptions.reload();
      return this.i18n.t('admin.llm.functionPage.errors.conflict', {
        courses: this.courseNames(error),
      });
    }
    if (error instanceof HttpErrorResponse && error.status === 404) {
      this.exceptions.reload();
      return this.i18n.t('admin.llm.functionPage.errors.coursesMissing', {
        courses: this.courseNames(error),
      });
    }
    return this.i18n.t('admin.llm.functionPage.errors.generic');
  }
  private courseName(id: string): string {
    const name = this.catalog.entries().find(course => course.id === id)?.name;
    if (name) return name;
    return this.i18n.t('admin.courseCatalog.unnamed');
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
    const ids = Array.isArray(raw) ? raw.map(String) : (this.applyIds() ?? this.pickSelected());
    return ids
      .map(id => this.catalog.entries().find(course => course.id === id)?.name ?? id)
      .join(', ');
  }
  /** The distinguishing line of a cohort: when it runs, as the catalog knows it. */
  private periodOf(course: CourseCatalogEntry): string {
    const format = (value: string): string => {
      const date = new Date(value);
      return Number.isNaN(date.getTime())
        ? ''
        : date.toLocaleDateString(this.i18n.lang(), { month: 'short', year: 'numeric' });
    };
    const from = format(course.startDate);
    const to = format(course.endDate);
    if (from && to) return `${from} – ${to}`;
    return from || to;
  }
  private asPolicy(exception: CourseFunctionPolicy): FunctionPolicy {
    return { ...exception, function: this.functionKey(), isDefault: false };
  }
  /** Mode text and tone of a policy: "Key de la organización", "Key del docente · …", "Apagada". */
  private modeBadgeOf(policy: FunctionPolicy | null): {
    tone: 'primary' | 'secondary' | 'neutral';
    text: string;
    pendingChip: string | null;
  } {
    const summary = summarizePolicy(policy);
    const badge = cardBadge(summary, (key, params) => this.i18n.t(key, params));
    return {
      tone: badge.tone,
      text:
        summary.mode === 'ORGANIZATION' && !summary.inherits
          ? this.i18n.t('admin.llm.functionPage.modes.ORGANIZATION')
          : badge.text,
      pendingChip: badge.pendingChip,
    };
  }
  private courseRow(
    course: CourseCatalogEntry,
    exception: CourseFunctionPolicy | undefined,
  ): GenericTableRow {
    const badge = this.modeBadgeOf(exception ? this.asPolicy(exception) : this.policyOfFunction());
    const source = this.i18n.t(
      exception ? 'admin.llm.functionPage.sourceOwn' : 'admin.llm.functionPage.sourceGeneral',
    );
    const pending = exception?.pendingRemoval
      ? this.i18n.t('admin.llm.functionPage.scheduledRemoval', {
          date: exception.pendingEffectiveAt ? shortDate(exception.pendingEffectiveAt) : '',
        })
      : (badge.pendingChip ?? '');
    return {
      id: course.id,
      course: course.name || this.i18n.t('admin.courseCatalog.unnamed'),
      detail: this.periodOf(course),
      effectiveMode: badge.text,
      tone: badge.tone,
      source: [source, pending].filter(Boolean).join(' · '),
      hasException: !!exception,
    };
  }
}
