import { NgTemplateOutlet } from '@angular/common';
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
import {
  ActivatedRoute,
  NavigationCancel,
  NavigationCancellationCode,
  NavigationEnd,
  NavigationError,
  Router,
} from '@angular/router';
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

import { errorBody, errorStatus } from '../../../../../../core/http/user-error-message';
import { I18nPort, TOrPipe, TPipe } from '../../../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import type { LeaveConfirmable } from '../../../../../../core/guards/unsaved-changes.guard';
import { BreadcrumbService } from '../../../../../../core/layout/breadcrumb/breadcrumb.service';
import { PageComponent } from '../../../../../../core/layout/page/page.component';
import { organizationPathPrefix } from '../../../../../../core/organization/organization-route.util';
import {
  AdminCourseCatalogService,
  type CourseCatalogEntry,
} from '../../../../data-access/admin-course-catalog.service';
import { reloadWhenDue } from '../../../../../../core/http/reload-when-due';
import { GLOBAL_SCOPE } from '../../../09-llm-providers/data-access/llm-provider.models';
import {
  COURSE_FUNCTIONS,
  FUNCTIONS,
  SCHEDULED_MODES,
  isCourseWithoutException,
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
import { NotebookSettingsPanelComponent } from '../notebook-settings-panel/notebook-settings-panel.component';

const MAX_BULK_COURSES = 200;
const COURSE_FILTERS = ['all', 'own', 'general'] as const;
type CourseFilter = (typeof COURSE_FILTERS)[number];
const PAGE_SIZE = 10;
/** Anchor of the exceptions section: the old courses URLs scroll to it. */
export const COURSE_EXCEPTIONS_ID = 'course-exceptions';

@Component({
  selector: 'app-llm-function-page',
  imports: [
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
    TOrPipe,
    NotebookSettingsPanelComponent,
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
  readonly policyEditor = viewChild<LlmFunctionPolicyComponent>('policyEditorRef');
  private readonly modelPanel = viewChild(LlmFunctionsPanelComponent);
  private readonly notebookPanel = viewChild(NotebookSettingsPanelComponent);
  /** Unsaved edits of the notebook tab of the course agent. */
  readonly notebookDirty = computed(() => this.notebookPanel()?.dirty() ?? false);
  private readonly impact = viewChild(FunctionPolicyImpactComponent);
  private readonly exceptionsSection = viewChild('exceptionsSection', { read: ElementRef });
  private readonly pendingScroll = signal(false);
  protected readonly applyEditor = viewChild<LlmFunctionPolicyComponent>('applyEditor');
  readonly functionKey = signal<LlmFunction>('TUTOR');
  readonly activeTab = signal('settings');
  readonly query = signal('');
  /** Which courses the table shows: every one, those with their own rule, or the rest. */
  readonly courseFilter = signal<CourseFilter>('all');
  /** Courses ticked in the table: one form sets the same rule for all of them. */
  readonly selected = signal<string[]>([]);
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
  /**
   * The policies for the model editor, which would otherwise read them a second time; null while
   * they cannot be read (`value()` throws in the error state).
   */
  readonly policyList = computed<readonly FunctionPolicy[] | null>(() =>
    this.policy.error() ? null : this.policy.value(),
  );
  /** The URL the router landed on: the tabs link to this same path, organization prefix included. */
  private readonly currentUrl = signal(this.router.url);
  /** Only functions with course overrides have the exceptions section. */
  readonly hasCourseSection = computed(() =>
    COURSE_FUNCTIONS.some(item => item.key === this.functionKey()),
  );
  readonly exceptions = this.models.coursePoliciesResource(
    () => this.functionKey(),
    () => this.hasCourseSection(),
  );
  /** The exceptions, or none while the list is unavailable: `value()` throws in the error state. */
  private readonly exceptionItems = computed<readonly CourseFunctionPolicy[]>(() =>
    this.exceptions.hasValue() ? this.exceptions.value() : [],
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
  /** A course that never had an exception answers 404: it is not a failure. */
  readonly courseHistoryMissing = computed(() =>
    isCourseWithoutException(this.courseHistory.error()),
  );
  /** Each cohort with its period: the same course name repeats from one cohort to the next. */
  readonly historyCourseOptions = computed<GenericSelectOption[]>(() => [
    { value: '', label: this.i18n.t('admin.llm.functionPage.historyAllCourses') },
    ...this.catalog.entries().map(course => ({
      value: course.id,
      label: this.courseLabel(course),
    })),
  ]);
  readonly historyCourseName = computed(() => {
    const course = this.catalog.entries().find(item => item.id === this.historyCourseId());
    return course ? this.courseLabel(course) : this.i18n.t('admin.courseCatalog.unnamed');
  });
  /** The models page under the organization of the current URL (see `tabItems`). */
  readonly modelsPath = computed(
    () => `${organizationPathPrefix(this.currentUrl())}/admin/llm/models`,
  );
  readonly tabItems = computed<GenericNavTabItem[]>(() => {
    const key = this.functionKey();
    // The path the router is on, not the one without the organization: a link without `/o/<org>`
    // is redirected, and `?tab=` must change on the URL the person is looking at.
    const prefix = organizationPathPrefix(this.currentUrl());
    const base = `${prefix}/admin/llm/models/${key.toLowerCase()}`;
    const items: GenericNavTabItem[] = [
      {
        id: 'settings',
        label: this.i18n.t('admin.llm.functionPage.tabs.settings'),
        href: `${base}?tab=settings`,
        link: base,
        queryParams: { tab: 'settings' },
      },
    ];
    if (key === 'AGENT') {
      items.push({
        id: 'notebook',
        label: this.i18n.t('admin.llm.functionPage.tabs.notebook'),
        href: `${base}?tab=notebook`,
        link: base,
        queryParams: { tab: 'notebook' },
      });
    }
    items.push({
      id: 'history',
      label: this.i18n.t('admin.llm.functionPage.tabs.history'),
      href: `${base}?tab=history`,
      link: base,
      queryParams: { tab: 'history' },
    });
    return items;
  });
  /** The course agent answers in the student notebook: only it has the notebook tab. */
  readonly hasNotebookTab = computed(() => this.functionKey() === 'AGENT');
  /** Courses of the catalog, to name the ones with their own notebook values. */
  readonly notebookCourses = computed(() =>
    this.catalog.entries().map(course => ({ id: course.id, label: this.courseLabel(course) })),
  );
  readonly functionName = computed(() =>
    this.i18n.t(`admin.llm.functions.${this.functionKey()}.name`),
  );
  /** The mode of the organization rule, as the card says it, for the badge next to the title. */
  readonly headerBadge = computed(() => this.modeBadgeOf(this.policyOfFunction()));
  /** Every change of the Configuración tab, model first: the bar and the review list them. */
  readonly changes = computed(() => [
    ...(this.modelPanel()?.modelChanges() ?? []),
    ...(this.policyEditor()?.changes() ?? []),
  ]);
  readonly modelDirty = computed(() => this.modelPanel()?.modelDirty() ?? false);
  readonly policyIsDirty = computed(() => this.policyEditor()?.dirty() ?? false);
  /** What the teacher key (or a function turned off) adds, inside the credential card. */
  readonly credentialLimits = computed(() => {
    const editor = this.policyEditor();
    return editor?.sideLimitsVisible() ? editor.sideLimits() : null;
  });
  /** The mode being edited (the stored one before the editor exists): the card names itself after it. */
  readonly policyMode = computed(
    () => this.policyEditor()?.mode() ?? summarizePolicy(this.policyOfFunction()).mode,
  );
  readonly settingsDirty = computed(() => this.modelDirty() || this.policyIsDirty());
  /** The policy could not be read: the editor holds defaults, and saving them would overwrite it. */
  readonly policyUnreadable = computed(() => !!this.policy.error());
  readonly saveBlocked = computed(
    () => this.policyUnreadable() || (this.modelPanel()?.modelInvalid() ?? false),
  );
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
  /**
   * "Salir sin guardar" holds for the whole navigation: a link without the organization prefix is
   * redirected to `/o/<org>/…`, which is a second navigation, and asking again would trap the
   * user in the dialog. It ends with the navigation (landed, failed or cancelled, not redirected).
   */
  private leaveApproved = false;
  readonly policyOfFunction = computed<FunctionPolicy | null>(
    () => this.policyList()?.find(item => item.function === this.functionKey()) ?? null,
  );
  readonly organizationMode = computed(() => this.policyOfFunction()?.mode ?? 'ORGANIZATION');
  /** Every course that passes the filter and the search, the ones with their own rule first. */
  readonly tableRows = computed<GenericTableRow[]>(() => {
    const overrides = new Map(this.exceptionItems().map(item => [item.courseId, item]));
    const query = this.query().trim().toLocaleLowerCase();
    const filter = this.courseFilter();
    return this.catalog
      .entries()
      .filter(course => {
        const own = overrides.has(course.id);
        if ((filter === 'own' && !own) || (filter === 'general' && own)) return false;
        const text = `${course.name} ${this.periodOf(course)}`.toLocaleLowerCase();
        return !query || text.includes(query);
      })
      .map(course => this.courseRow(course, overrides.get(course.id)))
      .sort((a, b) => Number(b['hasException']) - Number(a['hasException']));
  });
  /** The rows of the current page: the pager lives above the table, so the table never moves it. */
  readonly courseRows = computed<GenericTableRow[]>(() => {
    const start = this.page() * this.pageSize();
    return this.tableRows().slice(start, start + this.pageSize());
  });
  /**
   * The courses of the catalog with their own rule. An exception of a course the catalog does not
   * list (closed, or of another scope) is not a row of the table, so it counts nowhere.
   */
  readonly exceptionCount = computed(() => {
    const listed = new Set(this.catalog.entries().map(course => course.id));
    return this.exceptionItems().filter(item => listed.has(item.courseId)).length;
  });
  /** The courses that follow the general configuration. */
  readonly otherCourses = computed(() =>
    Math.max(0, this.catalog.entries().length - this.exceptionCount()),
  );
  readonly showCourseSearch = computed(() => this.catalog.entries().length > this.pageSize());
  /**
   * Why the table is empty. "Personalizados" with no course of its own rule is not a search that
   * found nothing: no course has a rule yet, and the way out is the list of every course.
   */
  readonly emptyCourses = computed(() => {
    const noneOwn =
      this.courseFilter() === 'own' && this.exceptionCount() === 0 && !this.query().trim();
    return noneOwn
      ? {
          title: this.i18n.t('admin.llm.functionPage.noOwnRulesTitle'),
          description: this.i18n.t('admin.llm.functionPage.noOwnRulesDescription'),
          action: this.i18n.t('admin.llm.functionPage.showAllCourses'),
        }
      : {
          title: this.i18n.t('admin.llm.functionPage.filteredEmptyTitle'),
          description: this.i18n.t('admin.llm.functionPage.filteredEmptyDescription'),
          action: this.i18n.t('common.actions.clearFilters'),
        };
  });
  /** The name of a row checkbox: the course and its period, never the id of the row. */
  readonly selectRowLabel = (row: GenericTableRow): string => {
    const detail = typeof row['detail'] === 'string' ? row['detail'] : '';
    const course = String(row['course'] ?? '');
    return this.i18n.t('admin.llm.functionPage.selectCourse', {
      course: detail ? `${course} (${detail})` : course,
    });
  };
  /** Todos / Personalizados / Generales, each with how many courses it holds. */
  readonly filterOptions = computed<GenericSegmentedOption[]>(() => {
    const own = this.exceptionCount();
    const counts: Record<CourseFilter, number> = {
      all: own + this.otherCourses(),
      own,
      general: this.otherCourses(),
    };
    return COURSE_FILTERS.map(value => ({
      value,
      label: this.i18n.t(`admin.llm.functionPage.filter.${value}`, { count: counts[value] }),
    }));
  });
  /** The bar and the review say how many courses a change of the general configuration reaches. */
  readonly affectsLine = computed(() => {
    const count = this.otherCourses();
    if (!this.policyIsDirty() || !this.hasCourseSection() || count === 0) return '';
    return this.i18n.t(
      count === 1 ? 'admin.llm.functionPage.affectsOne' : 'admin.llm.functionPage.affects',
      { count },
    );
  });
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
    (this.removeIds() ?? []).filter(id => this.exceptionItems().some(item => item.courseId === id)),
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
      ids.length === 1 ? this.exceptionItems().find(item => item.courseId === ids[0]) : undefined;
    return exception ? this.asPolicy(exception) : null;
  });
  readonly applyVersions = computed<Record<string, number>>(() =>
    Object.fromEntries(
      this.exceptionItems()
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
    // "Cambio programado" and the counters change by themselves once the date passes.
    reloadWhenDue(
      () => [
        this.policyOfFunction()?.pendingEffectiveAt,
        ...this.exceptionItems().map(item => item.pendingEffectiveAt),
      ],
      () => {
        this.policy.reload();
        if (this.hasCourseSection()) this.exceptions.reload();
      },
    );
    this.catalog.explainFailuresWhileOnDisplay(this.destroyRef);
    this.breadcrumbs.bindPageCrumbs(() => [{ label: this.functionName() }]);
    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(event => {
      const redirected =
        event instanceof NavigationCancel && event.code === NavigationCancellationCode.Redirect;
      if (
        !redirected &&
        (event instanceof NavigationEnd ||
          event instanceof NavigationCancel ||
          event instanceof NavigationError)
      ) {
        this.leaveApproved = false;
      }
      if (event instanceof NavigationEnd) {
        this.currentUrl.set(event.urlAfterRedirects);
      }
    });
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const raw = params.get('function')?.toUpperCase().replaceAll('-', '_');
      const match = FUNCTIONS.find(item => item.key === raw);
      if (!match) {
        void this.router.navigateByUrl(this.modelsPath(), { replaceUrl: true });
        return;
      }
      if (match.key !== this.functionKey()) {
        this.selected.set([]);
        this.courseFilter.set('all');
        this.query.set('');
        this.page.set(0);
        this.applyIds.set(null);
        this.removeIds.set(null);
        this.error.set('');
        this.notice.set('');
      }
      this.functionKey.set(match.key);
      this.historyCourseId.set('');
      // Switching function changes only the params: the catalog is asked for here too.
      if (this.hasCourseSection()) this.catalog.ensureLoaded();
    });
    // The catalog is read once per session: courses created or closed since then count too.
    if (this.hasCourseSection()) this.catalog.reload();
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      // `models` and `policy` were two tabs before, and `courses` is now a section of the first
      // one: their old links land on Configuración (the courses one scrolls to its section).
      const tab = params.get('tab') ?? 'settings';
      // `notebook` exists only on the course agent; a link to it on another function would
      // leave the page blank, so it lands on Configuración like the other unknown tabs.
      const notebook = tab === 'notebook' && this.hasNotebookTab();
      this.activeTab.set(tab === 'history' || notebook ? tab : 'settings');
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
  private scrollTo(section: ElementRef): void {
    const element = section.nativeElement as HTMLElement;
    element.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    element.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  }

  setSelected(ids: string[]): void {
    this.selected.set(ids);
  }
  setCourseFilter(value: string | number | boolean): void {
    const filter = COURSE_FILTERS.find(item => item === value);
    if (!filter) return;
    this.courseFilter.set(filter);
    this.page.set(0);
  }
  setPage(value: number): void {
    this.page.set(value);
  }
  clearCourseFilters(): void {
    this.courseFilter.set('all');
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
  /** "Personalizar" of the selection bar: one form for every ticked course. */
  customizeSelected(): void {
    this.openApply(this.selected());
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
    if (!(this.settingsDirty() || this.notebookDirty()) || this.leaveApproved) return true;
    if (targetUrl && this.pathOf(targetUrl) === this.pathOf(this.router.url)) return true;
    // A second attempt while the dialog is open answers the first one as "stay".
    this.leaveDecision?.(false);
    return new Promise<boolean>(resolve => {
      this.leaveDecision = resolve;
      this.confirmingLeave.set(true);
    });
  }
  private pathOf(url: string): string {
    return url.split(/[?#]/)[0];
  }
  answerLeave(leave: boolean): void {
    if (leave && this.leaveDecision) this.leaveApproved = true;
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
  /** Opens the policy form, once, for these courses: one reason, one date, one confirmation. */
  openApply(ids: string[]): void {
    if (!this.withinLimit(ids)) return;
    this.notice.set('');
    this.error.set('');
    this.applyIds.set(ids);
  }
  closeApply(): void {
    this.applyIds.set(null);
    this.error.set('');
  }
  onApplySaved(saved: boolean): void {
    if (!saved) return;
    this.closeApply();
    this.selected.set([]);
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
      this.exceptionItems()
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
  /**
   * The words for a failed request; a stale list is reloaded so the next try starts from the truth.
   * A `problem+json` answer arrives as an `ApiError` (auth interceptor), not as the raw
   * `HttpErrorResponse`: the status and body are read through the shared helpers, or a 409 of a
   * stale version read as "check your connection".
   */
  requestErrorText(error: unknown): string {
    const status = errorStatus(error);
    if (status === 422) {
      // Only `detail`: the body's `message` can be generic or technical text.
      const detail = errorBody(error)?.['detail'];
      return typeof detail === 'string' && detail.trim()
        ? detail
        : this.i18n.t('admin.llm.functionPage.errors.generic');
    }
    if (status === 409) {
      this.exceptions.reload();
      return this.i18n.t('admin.llm.functionPage.errors.conflict', {
        courses: this.courseNames(error),
      });
    }
    if (status === 404) {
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
  private courseNames(error: unknown): string {
    const details = errorBody(error) as {
      course_ids?: unknown;
      courseIds?: unknown;
      extensions?: { course_ids?: unknown; courseIds?: unknown };
    } | null;
    const raw =
      details?.courseIds ??
      details?.course_ids ??
      details?.extensions?.courseIds ??
      details?.extensions?.course_ids;
    const ids = Array.isArray(raw)
      ? raw.map(String)
      : (this.removeIds() ?? this.applyIds() ?? this.selected());
    return ids
      .map(
        id =>
          this.catalog.entries().find(course => course.id === id)?.name ??
          this.i18n.t('admin.llm.functionPage.unnamedCourse'),
      )
      .join(', ');
  }
  /** A cohort as a single line: its name and, when the catalog knows it, when it runs. */
  private courseLabel(course: CourseCatalogEntry): string {
    const name = course.name || this.i18n.t('admin.courseCatalog.unnamed');
    const period = this.periodOf(course);
    return period ? `${name} · ${period}` : name;
  }
  /** A history date in the reader's language, with its time. */
  formatHistoryDate(value: string): string {
    return new Date(value).toLocaleString(this.i18n.lang(), {
      dateStyle: 'short',
      timeStyle: 'short',
    });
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
        summary.mode === 'ORGANIZATION'
          ? this.i18n.t('admin.llm.functionPage.modes.ORGANIZATION')
          : badge.text,
      pendingChip: badge.pendingChip,
    };
  }
  private courseRow(
    course: CourseCatalogEntry,
    exception: CourseFunctionPolicy | undefined,
  ): GenericTableRow {
    // A course on the general configuration says only that: its mode is the card above.
    const badge = exception
      ? this.modeBadgeOf(this.asPolicy(exception))
      : {
          tone: 'neutral' as const,
          text: this.i18n.t('admin.llm.functionPage.sourceGeneral'),
          pendingChip: null,
        };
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
      source: pending,
      hasException: !!exception,
    };
  }
}
