import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { Subscription, concat, defer, switchMap, toArray } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericDisclosure,
  GenericInput,
  GenericSelect,
  GenericSelectGroup,
  GenericSelectOption,
  GenericSkeleton,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { ToastService } from '../../../../../core/services/toast.service';

import {
  PlanIssue,
  PlanContext,
  evaluationOrder,
  locateServerIssues,
  countPlanChanges,
  planItemKey,
  planNavItems,
  publishPreview,
  validatePlan,
} from '../../data-access/grading-plan-draft';
import { planIssueText } from '../../data-access/grading-plan-issue-text';
import { planFromPreset } from '../../data-access/grading-plan-presets';
import { PlanItem } from '../../data-access/plan-items';
import {
  GradingPlanTemplate,
  planTemplateIdOf,
  planTemplateKey,
  sameTemplateName,
} from '../../data-access/grading-plan-templates.models';
import { GradingPlanTemplatesStore } from '../../data-access/grading-plan-templates.store';
import {
  GradingPlanDocument,
  GradingPlanItem,
  GradingPlanState,
  PLAN_MAX_ITEMS,
  PLAN_DIMENSIONS,
  PlanDimension,
  PlanPromptEntry,
  GradingPlanSimulationResponse,
  PlanSimulationCaseInput,
  adjustPlanWeights,
  newCatalogItem,
  newDimensionItem,
  newLlmItem,
  planBase,
} from '../../data-access/grading-plan.models';
import { GradingPlanService, GradingPlanWriteError } from '../../data-access/grading-plan.service';
import { LanguageCatalogService } from '../../data-access/language-catalog.service';
import { RubricStyleCheck } from '../../data-access/rubric-authoring.models';
import { CatalogCriterion, paramKey } from '../../data-access/rubric-document.models';
import { CriterionSupport, criterionSupport, defaultParams } from '../../data-access/rubric-draft';
import { RubricSaveOptions } from '../../data-access/rubric-save-options';
import {
  CatalogChoiceCategory,
  DimensionChoice,
  GradingPlanAddDialogComponent,
  NewAiCriterion,
} from '../../ui/grading-plan-add-dialog/grading-plan-add-dialog.component';
import {
  GradingPlanItemPanelComponent,
  PlanItemChange,
  PlanParamChange,
} from '../../ui/grading-plan-item-panel/grading-plan-item-panel.component';
import { GradingPlanPromptComponent } from '../../ui/grading-plan-prompt/grading-plan-prompt.component';
import { GradingPlanSimulationComponent } from '../../ui/grading-plan-simulation/grading-plan-simulation.component';
import { GradingPlanTemplateDialogComponent } from '../../ui/grading-plan-template-dialog/grading-plan-template-dialog.component';
import { LanguageCatalogNoticeComponent } from '../../ui/language-catalog-notice/language-catalog-notice.component';
import { PlanNavComponent } from '../../ui/plan-nav/plan-nav.component';
import { PlanTotalComponent } from '../../ui/plan-total/plan-total.component';

/** Value of the starting-point select that means "none of the ready-made levels". */
const CUSTOM_PRESET_KEY = 'custom';

/** A line of the summary at the top: where the problem is and what it says. */
interface SummaryLine {
  readonly where: string;
  readonly text: string;
}

/** Pause after the last edit before the draft prompts are asked for again. */
const DRAFT_PROMPT_DEBOUNCE_MS = 600;

/** Sidebar key of the single plan prompt; the row exists only while the plan has AI criteria. */
const PROMPT_KEY = 'prompt';

/**
 * Container of the rubric tab when the hybrid grading plan is on. One plan holds the items the
 * system checks and the ones the AI grades, with absolute weights that add up to exactly 100.
 * Saving writes a candidate version that the backend activates once no AI item waits for a
 * prompt approval; the tab shows that state and lets the teacher review and approve each prompt.
 *
 * It keeps the public API the page uses (`pendingChanges`, `isDirty`, `isSaving`,
 * `canSaveChanges`, `saveChanges`, `discardChanges`) so the header buttons and the exit guard work
 * the same as with the legacy editors.
 */
@Component({
  selector: 'app-grading-plan-tab',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericDisclosure,
    GenericInput,
    GenericSelect,
    GenericSkeleton,
    GenericTabs,
    GradingPlanAddDialogComponent,
    GradingPlanItemPanelComponent,
    LanguageCatalogNoticeComponent,
    GradingPlanPromptComponent,
    GradingPlanSimulationComponent,
    GradingPlanTemplateDialogComponent,
    PlanNavComponent,
    PlanTotalComponent,
    TPipe,
  ],
  templateUrl: './grading-plan-tab.component.html',
  styleUrl: './grading-plan-tab.component.css',
  providers: [GradingPlanTemplatesStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradingPlanTabComponent {
  readonly challengeId = input.required<string>();
  /** Whether the course lets the AI grade: without it no AI criterion can be added. */
  readonly aiEnabled = input<boolean | undefined>(false);
  /** Whether an AI criterion can be added: the course (and the node) allow the AI. */
  readonly aiOffered = computed(() => this.aiEnabled() === true);
  /** Language of the challenge; the plan only applies to it. */
  readonly language = input('JAVA');
  /** Challenge type being authored; refactoring uses its own rubric metadata. */
  readonly challengeType = input<string | undefined>(undefined);

  private readonly service = inject(GradingPlanService);
  private readonly languageCatalog = inject(LanguageCatalogService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly nav = viewChild(PlanNavComponent);
  private readonly promptPanel = viewChild(GradingPlanPromptComponent);

  /** The professor's own templates of this language, offered next to the built-in levels. */
  readonly templates = inject(GradingPlanTemplatesStore);

  readonly state = this.service.state(() => this.challengeId());
  private readonly catalogResource = this.service.catalog(() => true);
  private readonly presetsResource = this.service.presets(() => this.language());

  readonly ready = computed(() => this.state.hasValue());
  readonly loadFailed = computed(() => !!this.state.error());
  /** Without the language catalog the plan's dimensions are unknown: nothing is assumed or saved. */
  readonly catalogFailed = computed(() => this.languageCatalog.failed());
  readonly loading = computed(
    () =>
      (!this.ready() && !this.loadFailed()) ||
      (!this.catalogFailed() && !this.languageCatalog.ready()),
  );
  private readonly stored = computed<GradingPlanState | undefined>(() =>
    this.state.hasValue() ? this.state.value() : undefined,
  );
  /** The challenge already has a saved plan (candidate or active). */
  readonly hasStored = computed(() => (this.stored()?.candidate ?? this.stored()?.active) != null);
  private readonly base = computed<GradingPlanDocument | null>(() =>
    this.ready() ? planBase(this.stored(), this.language()) : null,
  );
  /** What the teacher edits; it starts over whenever the stored plan changes (save, reload). */
  readonly draft = linkedSignal<GradingPlanDocument | null, GradingPlanDocument | null>({
    source: this.base,
    computation: base => base,
  });

  readonly saving = signal(false);
  /** Item whose prompt approval is in flight. */
  readonly approving = signal<string | null>(null);
  readonly selectedKey = signal<string | null>(null);
  /** The teacher asked for the prompt before the plan loaded: open it as soon as the draft arrives. */
  private readonly promptFocusPending = signal(false);
  readonly navCollapsed = signal(false);
  readonly addOpen = signal(false);
  readonly presetKey = signal(CUSTOM_PRESET_KEY);
  /** What the "Starting point" select shows: back to the one in force when a change is cancelled. */
  readonly presetChoice = linkedSignal(() => this.presetKey());
  /** The level or template that would replace the edited evaluations, until it is confirmed. */
  readonly pendingPreset = signal<string | null>(null);
  readonly activeView = signal('edit');
  readonly simulationResult = signal<GradingPlanSimulationResponse | null>(null);
  readonly simulationLoading = signal(false);
  readonly simulationFailed = signal(false);
  private simulationRequest: Subscription | null = null;
  /** Problems the backend found, placed on their rows. */
  private readonly serverIssues = signal<readonly PlanIssue[]>([]);
  /** The backend rejected the plan as a whole, without saying which field. */
  readonly rejectedAsWhole = signal(false);
  /** The last save failure is shown only on the form (marked problems or a rejected plan). */
  readonly saveFailureInline = computed(
    () => this.rejectedAsWhole() || this.serverIssues().length > 0,
  );
  /**
   * The plan the backend holds now, after a save answered 409. The teacher's draft is kept: the next
   * save starts from this candidate, unless they choose to load it instead of their edits.
   */
  private readonly conflict = signal<GradingPlanState | null>(null);
  /** Whether the conflict notice is on screen. */
  readonly conflictNotice = signal(false);

  // Language: what it weighs and which style checks it offers.
  private readonly descriptor = computed(() => {
    const listed = this.languageCatalog.descriptor(this.language());
    if (!listed || this.challengeType()?.toUpperCase() !== 'REFACTORING' || !listed.refactoring) {
      return listed;
    }
    return { ...listed, ...listed.refactoring };
  });
  /**
   * Without a descriptor (the catalog failed or does not offer the language) what the language
   * weighs is unknown: the saved plan is shown as stored, never reduced to correctness, and
   * nothing can be edited or saved until the descriptor is back.
   */
  readonly languageKnown = computed(() => this.descriptor() !== undefined);
  /** The plan is read-only because the language metadata is missing (not because a save is running). */
  readonly languageLocked = computed(() => !this.languageKnown());
  /** Display name of the challenge language, for the notice. */
  readonly languageName = computed(() => this.languageCatalog.definition(this.language()).label);
  private readonly applicableDimensions = computed<readonly string[] | undefined>(
    () => this.descriptor()?.applicableDimensions,
  );
  // Locked without a descriptor: the checks the plan already stores stay shown as chosen.
  readonly allStyleChecks = computed<readonly RubricStyleCheck[]>(
    () => this.descriptor()?.availableStyleChecks ?? this.styleChecks(),
  );
  readonly defaultStyleChecks = computed<readonly RubricStyleCheck[]>(
    () => this.descriptor()?.defaultStyleChecks ?? [],
  );

  // Problems.
  /** What the checks need to know of the challenge: its language and the catalog. */
  private readonly context = computed<PlanContext>(() => ({
    language: this.language(),
    catalog: this.catalogById(),
    applicableDimensions: this.applicableDimensions(),
  }));
  private readonly clientIssues = computed(() => {
    const draft = this.draft();
    return draft ? validatePlan(draft, this.context()) : [];
  });
  readonly issues = computed(() => [...this.clientIssues(), ...this.serverIssues()]);
  readonly planValid = computed(() => this.clientIssues().length === 0);

  // Sidebar.
  private readonly groups = computed(() => {
    const draft = this.draft();
    return draft ? planNavItems(draft, this.issues()) : { systemItems: [], aiItems: [] };
  });
  readonly systemItems = computed(() => this.groups().systemItems);
  /**
   * The AI group: the one plan prompt first, when the plan actually has AI criteria, and then the
   * criteria themselves. Selecting the prompt opens its single document; a plan without AI items
   * has no prompt row at all.
   */
  readonly aiItems = computed<readonly PlanItem[]>(() => {
    const criteria = this.groups().aiItems;
    if (this.reviewItems().length === 0) return criteria;
    this.i18n.lang();
    return [
      {
        key: PROMPT_KEY,
        family: 'ai',
        label: this.i18n.t('rubricAuthoring.gradingPlan.prompt.navLabel'),
        literal: true,
        share: null,
        applicable: true,
        hasIssues: this.promptPending() || this.showDraftPreview(),
        tone: 0,
      },
      ...criteria,
    ];
  });
  readonly activeKey = computed(() => {
    const keys = [...this.systemItems(), ...this.aiItems()].map(item => item.key);
    const picked = this.selectedKey();
    return picked && keys.includes(picked) ? picked : (keys[0] ?? '');
  });
  readonly total = computed(
    () =>
      Math.round((this.draft()?.items.reduce((sum, item) => sum + item.weight, 0) ?? 0) * 100) /
      100,
  );

  // Public API of the tab (same as the legacy editors).
  readonly pendingChanges = computed(() => {
    const base = this.base();
    const draft = this.draft();
    return base && draft ? countPlanChanges(base, draft) : 0;
  });
  readonly isDirty = computed(() => this.pendingChanges() > 0);
  readonly isSaving = computed(() => this.saving());
  /** Disables every control: a save is running or the language metadata is missing. */
  readonly locked = computed(() => this.saving() || this.languageLocked());
  readonly canSaveChanges = computed(
    () =>
      this.ready() &&
      this.languageKnown() &&
      !this.saving() &&
      this.approving() === null &&
      this.clientIssues().length === 0 &&
      this.isDirty(),
  );

  // Candidate and active state.
  readonly activeVersion = computed(() => this.stored()?.active?.version ?? null);
  readonly candidateVersion = computed(() => this.stored()?.candidate?.version ?? null);
  readonly pendingItemIds = computed(() => this.stored()?.pendingPromptItemIds ?? []);
  /** The saved plan was read, so `promptPending` is an answer and not a blank. */
  readonly promptKnown = computed(() => this.state.hasValue());
  /** A saved AI prompt still waits for the teacher: leaving now would strand the plan half-approved. */
  readonly promptPending = computed(() => this.pendingItemIds().length > 0);
  readonly waiting = computed(
    () =>
      !!this.stored()?.candidate &&
      this.stored()?.candidate?.planVersionId !== this.stored()?.active?.planVersionId,
  );
  readonly preview = computed(() => {
    const draft = this.draft();
    return draft ? publishPreview(draft) : null;
  });
  readonly previewNames = computed(() =>
    (this.draft()?.items ?? [])
      .filter(item => this.preview()?.aiItemIds.includes(item.itemId))
      .map(item => item.configuration.label || item.itemId)
      .join(', '),
  );

  // Prompts waiting for approval.
  readonly prompts = signal<readonly PlanPromptEntry[]>([]);
  readonly promptsLoading = signal(false);
  readonly promptsFailed = signal(false);
  private promptRequest: Subscription | null = null;

  // Dialog data.
  readonly dimensionChoices = computed<readonly DimensionChoice[]>(() => {
    const items = this.draft()?.items ?? [];
    return PLAN_DIMENSIONS.map(value => ({
      value,
      blocked: !this.applicableDimensions()?.includes(value.toLowerCase())
        ? 'notApplicable'
        : items.some(item => item.refType === 'DIMENSION' && item.refId === value)
          ? 'added'
          : null,
    }));
  });
  private readonly catalog = computed(() =>
    this.catalogResource.hasValue() ? this.catalogResource.value() : undefined,
  );
  private readonly catalogById = computed(
    () =>
      new Map<string, CatalogCriterion>(
        (this.catalog()?.categories ?? []).flatMap(category =>
          category.criteria.map(criterion => [criterion.id, criterion] as const),
        ),
      ),
  );
  private readonly categoryOf = computed(
    () =>
      new Map<string, string>(
        (this.catalog()?.categories ?? []).flatMap(category =>
          category.criteria.map(criterion => [criterion.id, category.name] as const),
        ),
      ),
  );
  /** The catalog by category, each criterion with what the language and the plan say about it. */
  readonly catalogChoices = computed<readonly CatalogChoiceCategory[]>(() => {
    const used = (this.draft()?.items ?? [])
      .filter(item => item.refType === 'CATALOG_CRITERION')
      .map(item => item.refId);
    return (this.catalog()?.categories ?? []).map(category => ({
      id: category.id,
      name: category.name,
      criteria: category.criteria.map(criterion => {
        const support = criterionSupport(criterion, this.language());
        return {
          criterion,
          blocked: used.includes(criterion.id)
            ? ('added' as const)
            : support.applicability === 'NOT_APPLICABLE'
              ? ('notApplicable' as const)
              : null,
          partial: support.applicability === 'PARTIAL',
          reason: support.reason,
        };
      }),
    }));
  });
  /** Place of each item when the plan is graded. */
  readonly order = computed(() => evaluationOrder(this.draft()?.items ?? []));
  readonly full = computed(() => (this.draft()?.items.length ?? 0) >= PLAN_MAX_ITEMS);
  readonly presetOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const presets = this.presetsResource.hasValue() ? this.presetsResource.value().presets : [];
    return [
      ...presets.map(preset => ({ value: preset.id, label: preset.name })),
      { value: CUSTOM_PRESET_KEY, label: this.i18n.t('rubricAuthoring.preset.custom') },
    ];
  });
  /**
   * The starting points in two labelled groups once the professor has templates; without them the
   * select is the plain list of built-in levels it always was.
   */
  readonly presetGroups = computed<GenericSelectGroup[]>(() => {
    this.i18n.lang();
    const templates = this.templates.templates();
    if (templates.length === 0) return [];
    return [
      {
        label: this.i18n.t('rubricAuthoring.gradingPlan.templates.groupBuiltIn'),
        options: this.presetOptions(),
      },
      {
        label: this.i18n.t('rubricAuthoring.gradingPlan.templates.groupMine'),
        options: templates.map(template => ({
          value: planTemplateKey(template.templateId),
          label: template.name,
        })),
      },
    ];
  });

  /**
   * What the starting point on screen is for, as the catalog describes it. Empty for Personalizada
   * and for a template of the professor, which only has a name.
   */
  readonly presetDescription = computed(() => {
    const presets = this.presetsResource.hasValue() ? this.presetsResource.value().presets : [];
    return presets.find(preset => preset.id === this.presetKey())?.description ?? '';
  });

  // Templates: saving the plan under a name and deleting templates.
  readonly templateDialogOpen = signal(false);
  readonly templateName = signal('');
  /**
   * The template the draft was last loaded from or saved as. Unlike the preset key it survives edits,
   * so the save dialog can still offer that name to update the template.
   */
  private readonly appliedTemplateId = signal<string | null>(null);
  /** The template the starting point select shows now, while the draft is still untouched. */
  readonly selectedTemplate = computed(() => {
    const id = planTemplateIdOf(this.presetKey());
    return id ? this.templates.find(id) : undefined;
  });
  /** The template whose delete is waiting for the professor's answer. */
  readonly deleteTarget = signal<GradingPlanTemplate | null>(null);
  /** The name typed is one the professor already uses: saving replaces that template. */
  readonly overwritingTemplate = computed(() => {
    const name = this.templateName();
    return (
      name.trim() !== '' && this.templates.templates().some(t => sameTemplateName(t.name, name))
    );
  });
  /** Language of another template that already uses the typed name, or null. */
  readonly nameClashLanguage = computed(() => {
    const name = this.templateName();
    return name.trim() === '' ? null : this.templates.languageOfClash(name);
  });
  /** The professor has 50 templates and the typed name would be a new one. */
  readonly templateCapReached = computed(
    () => this.templates.atCapacity() && !this.overwritingTemplate() && !this.nameClashLanguage(),
  );
  /** Saving as a template needs a plan the editor already accepts. */
  readonly templateSaveDisabled = computed(
    () =>
      !this.planValid() ||
      this.templates.saving() ||
      this.draft() === null ||
      this.languageLocked(),
  );
  readonly deleteTitle = computed(() => {
    this.i18n.lang();
    return this.i18n.t('rubricAuthoring.gradingPlan.templates.manage.deleteTitle', {
      name: this.deleteTarget()?.name ?? '',
    });
  });

  readonly viewTabs = computed(() => {
    this.i18n.lang();
    return [
      { id: 'edit', label: this.i18n.t('rubricAuthoring.gradingPlan.simulation.tabEdit') },
      { id: 'simulate', label: this.i18n.t('rubricAuthoring.gradingPlan.simulation.tabTest') },
    ];
  });
  readonly styleItem = computed(() =>
    this.draft()?.items.find(item => item.refType === 'DIMENSION' && item.refId === 'STYLE'),
  );
  readonly styleChecks = computed<readonly RubricStyleCheck[]>(() => {
    const checks = this.styleItem()?.configuration.params['styleChecks'];
    return Array.isArray(checks) ? (checks as RubricStyleCheck[]) : [];
  });

  /** Lines of the summary at the top, one per problem. */
  readonly summary = computed<readonly SummaryLine[]>(() => {
    this.i18n.lang();
    const draft = this.draft();
    if (!draft) return [];
    return this.issues().map(issue => ({
      where: this.whereOf(draft, issue),
      text: planIssueText(this.i18n, issue),
    }));
  });
  readonly statusText = computed(() => {
    this.i18n.lang();
    const count = this.issues().length;
    return this.i18n.t(
      count === 0
        ? 'rubricAuthoring.gradingPlan.status.ok'
        : 'rubricAuthoring.gradingPlan.status.issues',
      { count },
    );
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.promptRequest?.unsubscribe();
      this.simulationRequest?.unsubscribe();
      this.draftRequest?.unsubscribe();
      if (this.draftTimer) clearTimeout(this.draftTimer);
    });
    effect(() => this.templates.language.set(this.language()));
    // The preview follows the draft once the teacher pauses typing.
    effect(() => {
      this.draft();
      const shown = this.showDraftPreview();
      untracked(() => {
        if (this.draftTimer) clearTimeout(this.draftTimer);
        this.draftTimer = shown
          ? setTimeout(() => this.refreshDraftPrompts(), DRAFT_PROMPT_DEBOUNCE_MS)
          : null;
      });
    });
    // The prompts to review belong to the saved candidate, whenever AI items wait for approval.
    effect(() => {
      const stored = this.stored();
      const challengeId = this.challengeId();
      untracked(() => this.loadPrompts(challengeId, stored));
    });
    // A focus requested before the plan arrived waits for the draft, then opens the prompt.
    effect(() => {
      if (!this.promptFocusPending()) return;
      if (this.reviewItems().length === 0) return;
      untracked(() => {
        this.promptFocusPending.set(false);
        this.openPromptReview();
      });
    });
  }

  /** Saves from outside the tab (the page header) down the same path. */
  saveChanges(options?: RubricSaveOptions): void {
    const draft = this.draft();
    if (!this.canSaveChanges() || !draft) {
      options?.onSettled?.(false);
      return;
    }
    this.saving.set(true);
    this.service
      .save(this.challengeId(), this.expectedCandidateId(), draft, options?.approvePrompts ?? false)
      .subscribe({
        next: saved => {
          this.state.set(saved);
          this.clearConflict();
          this.saving.set(false);
          this.serverIssues.set([]);
          this.rejectedAsWhole.set(false);
          // A backend that does not know the teacher's rules ignores them and answers the plan it already
          // had: say so and keep the text, instead of showing a prompt that is not the one that was written.
          const sent = draft.promptInstructions ?? null;
          if (sent !== null && (saved.candidate?.document.promptInstructions ?? null) !== sent) {
            this.draft.set(draft);
            this.toast.error(this.i18n.t('rubricAuthoring.gradingPlan.prompt.notStored'));
            options?.onSettled?.(false);
            return;
          }
          if (options?.approvePrompts) {
            this.toast.success(this.i18n.t('rubricAuthoring.gradingPlan.prompt.approvedToast'));
          } else if (!options?.quietSuccess) {
            const active =
              !!saved.active && saved.active.planVersionId === saved.candidate?.planVersionId;
            this.toast.success(
              this.i18n.t(
                active
                  ? 'rubricAuthoring.gradingPlan.saved.active'
                  : 'rubricAuthoring.gradingPlan.saved.waiting',
              ),
            );
          }
          options?.onSettled?.(true);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.handleSaveError(error);
          options?.onSettled?.(false);
        },
      });
  }

  /** Goes back to the last saved plan. */
  discardChanges(): void {
    if (this.saving()) return;
    if (this.conflict()) {
      this.loadCurrent();
      return;
    }
    this.draft.set(this.base());
    this.serverIssues.set([]);
    this.rejectedAsWhole.set(false);
    this.presetKey.set(CUSTOM_PRESET_KEY);
    this.appliedTemplateId.set(null);
  }

  reload(): void {
    this.state.reload();
  }

  reloadLanguageCatalog(): void {
    this.languageCatalog.reload();
  }

  simulate(cases: readonly PlanSimulationCaseInput[]): void {
    const document = this.draft();
    if (!document || this.simulationLoading() || this.clientIssues().length > 0) return;
    this.simulationRequest?.unsubscribe();
    this.simulationResult.set(null);
    this.simulationFailed.set(false);
    this.simulationLoading.set(true);
    const submittedDraft = JSON.stringify(document);
    this.simulationRequest = this.service.simulate(this.challengeId(), document, cases).subscribe({
      next: result => {
        if (JSON.stringify(this.draft()) === submittedDraft) this.simulationResult.set(result);
        this.simulationLoading.set(false);
      },
      error: () => {
        this.simulationLoading.set(false);
        this.simulationFailed.set(true);
      },
    });
  }

  clearSimulation(): void {
    this.simulationResult.set(null);
    this.simulationFailed.set(false);
  }

  /** After a conflict: drops the teacher's edits and shows the plan the backend holds. */
  loadCurrent(): void {
    const latest = this.conflict();
    if (!latest) return;
    this.state.set(latest);
    this.clearConflict();
    this.serverIssues.set([]);
    this.rejectedAsWhole.set(false);
    this.presetKey.set(CUSTOM_PRESET_KEY);
    this.appliedTemplateId.set(null);
  }

  /** After a conflict: keeps editing; the next save is made on top of the current candidate. */
  keepEditing(): void {
    this.conflictNotice.set(false);
  }

  // Editing.
  selectItem(key: string): void {
    this.selectedKey.set(key);
  }

  /**
   * Opens the single plan prompt and brings its panel into view. Used by the blocked exit and by
   * the waiting callout, so the teacher lands exactly where the approval happens.
   */
  focusPromptReview(): void {
    if (this.reviewItems().length === 0) {
      // The plan is still loading (for example, the rubric tab was never opened): remember the
      // request and let the effect open it when the draft has its AI criteria.
      this.promptFocusPending.set(true);
      return;
    }
    this.promptFocusPending.set(false);
    this.openPromptReview();
  }

  /** Selects the prompt, leaves the plan in the editing view and reveals the panel. */
  private openPromptReview(): void {
    this.selectedKey.set(PROMPT_KEY);
    this.activeView.set('edit');
    afterNextRender(() => this.promptPanel()?.revealNow(), { injector: this.injector });
  }

  changeItem(index: number, change: PlanItemChange): void {
    this.updateItem(index, item => ({
      ...item,
      weight: change.weight ?? item.weight,
      minimum: change.minimum === undefined ? item.minimum : change.minimum,
      priority: change.priority ?? item.priority,
      configuration: {
        ...item.configuration,
        label: change.label ?? item.configuration.label,
        description: change.description ?? item.configuration.description,
      },
    }));
  }

  /** Which evaluation the teacher is about to take out of the plan; null when none. */
  readonly removalIndex = signal<number | null>(null);

  /** Asks first: taking an evaluation out also drops what was written in it. */
  askRemoveItem(index: number): void {
    if (!this.draft() || this.saving()) return;
    this.removalIndex.set(index);
  }

  confirmRemoveItem(): void {
    const index = this.removalIndex();
    this.removalIndex.set(null);
    if (index !== null) this.removeItem(index);
  }

  cancelRemoveItem(): void {
    this.removalIndex.set(null);
  }

  removeItem(index: number): void {
    const draft = this.draft();
    if (!draft || this.saving()) return;
    const gone = draft.items[index];
    const remaining = draft.items.filter((_, position) => position !== index);
    this.edit({ ...draft, items: remaining });
    if (this.activeKey() !== planItemKey(gone.itemId)) return;
    const neighbour = remaining[index] ?? remaining[index - 1];
    this.selectedKey.set(neighbour ? planItemKey(neighbour.itemId) : null);
    // The button that had the focus went with its row: hand the focus to the open one.
    if (neighbour) {
      const key = planItemKey(neighbour.itemId);
      afterNextRender(() => this.nav()?.focusItem(key), { injector: this.injector });
    }
  }

  addDimension(dimension: PlanDimension): void {
    this.append(newDimensionItem(dimension, this.usedIds(), this.defaultStyleChecks()));
  }

  addCriterion(criterion: CatalogCriterion): void {
    this.append(newCatalogItem(criterion, this.usedIds(), defaultParams(criterion)));
  }

  /** A parameter of a catalog criterion changed. */
  changeParam(index: number, change: PlanParamChange): void {
    this.updateItem(index, item => ({
      ...item,
      configuration: {
        ...item.configuration,
        params: { ...item.configuration.params, [paramKey(change.id)]: change.value },
      },
    }));
  }

  /** What the catalog says about the criterion of an item, for its panel. */
  criterionOf(item: GradingPlanItem): CatalogCriterion | undefined {
    return item.refType === 'CATALOG_CRITERION' ? this.catalogById().get(item.refId) : undefined;
  }

  categoryName(item: GradingPlanItem): string {
    return this.categoryOf().get(item.refId) ?? '';
  }

  supportOf(item: GradingPlanItem): CriterionSupport {
    const criterion = this.criterionOf(item);
    return criterion
      ? criterionSupport(criterion, this.language())
      : { applicability: 'APPLICABLE', reason: '' };
  }

  addAi(criterion: NewAiCriterion): void {
    this.append(newLlmItem(criterion.label, criterion.description, this.usedIds()));
  }

  changeThreshold(text: string): void {
    const draft = this.draft();
    if (draft) this.edit({ ...draft, passingThreshold: text.trim() === '' ? NaN : Number(text) });
  }

  adjustWeights(): void {
    const draft = this.draft();
    if (draft && !this.saving()) this.edit({ ...draft, items: adjustPlanWeights(draft.items) });
  }

  /**
   * A level or a template replaces every evaluation of the draft: with unsaved edits it is asked
   * first, so they are not lost by a pick in a select.
   * @param id the level or template picked
   */
  requestPreset(id: string): void {
    if (id === this.presetKey()) return;
    if (this.isDirty()) this.pendingPreset.set(id);
    else this.choosePreset(id);
  }

  confirmPreset(): void {
    const id = this.pendingPreset();
    this.pendingPreset.set(null);
    if (id !== null) this.choosePreset(id);
  }

  cancelPreset(): void {
    this.pendingPreset.set(null);
    this.presetChoice.set(this.presetKey());
  }

  choosePreset(id: string): void {
    const templateId = planTemplateIdOf(id);
    if (templateId !== null) {
      this.chooseTemplate(id, templateId);
      return;
    }
    const draft = this.draft();
    const applicable = this.applicableDimensions();
    if (!applicable) return;
    const presets = this.presetsResource.hasValue() ? this.presetsResource.value().presets : [];
    const preset = presets.find(candidate => candidate.id === id);
    if (!draft || !preset) {
      this.presetKey.set(CUSTOM_PRESET_KEY);
      return;
    }
    const criteria = [...this.catalogById().values()].filter(
      criterion => criterionSupport(criterion, this.language()).applicability !== 'NOT_APPLICABLE',
    );
    this.edit(
      planFromPreset(preset, draft.language, applicable, criteria, draft.instructionSections),
    );
    this.presetKey.set(id);
    this.appliedTemplateId.set(null);
    this.selectedKey.set(null);
  }

  /** Loads a template of the professor into the draft, the way a built-in level is loaded. */
  private chooseTemplate(key: string, templateId: string): void {
    const draft = this.draft();
    const template = this.templates.find(templateId);
    if (!draft || !template) {
      this.presetKey.set(CUSTOM_PRESET_KEY);
      return;
    }
    this.edit({ ...template.document, language: draft.language });
    this.presetKey.set(key);
    this.appliedTemplateId.set(templateId);
    this.selectedKey.set(null);
  }

  openTemplateDialog(): void {
    if (this.templateSaveDisabled()) return;
    const applied = this.appliedTemplateId();
    // Starting from a template, even after editing it, the name offered is its own: saving again
    // updates it.
    this.templateName.set((applied ? this.templates.find(applied)?.name : undefined) ?? '');
    this.templates.clearSaveFailure();
    this.templateDialogOpen.set(true);
  }

  closeTemplateDialog(): void {
    if (this.templates.saving()) return;
    this.templateDialogOpen.set(false);
    this.templates.clearSaveFailure();
  }

  saveTemplate(name: string): void {
    const draft = this.draft();
    if (!draft || !this.planValid()) return;
    if (this.templates.languageOfClash(name) !== null || this.templateCapReached()) return;
    this.templates.save(name, draft, template => {
      this.presetKey.set(planTemplateKey(template.templateId));
      this.appliedTemplateId.set(template.templateId);
      this.templateDialogOpen.set(false);
    });
  }

  askDeleteTemplate(template: GradingPlanTemplate): void {
    if (this.templates.removingId() !== null) return;
    this.deleteTarget.set(template);
  }

  cancelDeleteTemplate(): void {
    if (this.templates.removingId() !== null) return;
    this.deleteTarget.set(null);
  }

  /** Deleting a template never touches the draft; only a starting point that pointed at it goes. */
  confirmDeleteTemplate(): void {
    const target = this.deleteTarget();
    if (!target) return;
    this.templates.remove(target, gone => {
      this.deleteTarget.set(null);
      if (gone && this.presetKey() === planTemplateKey(target.templateId)) {
        this.presetKey.set(CUSTOM_PRESET_KEY);
      }
      if (gone && this.appliedTemplateId() === target.templateId) this.appliedTemplateId.set(null);
      // The row that had the focus went with the template: hand it to the starting-point select.
      afterNextRender(
        () => this.host.nativeElement.querySelector<HTMLSelectElement>('.preset select')?.focus(),
        { injector: this.injector },
      );
    });
  }

  applyStyleChecks(checks: readonly RubricStyleCheck[]): void {
    const index = this.draft()?.items.findIndex(item => item === this.styleItem()) ?? -1;
    if (index < 0) return;
    this.updateItem(index, item => ({
      ...item,
      configuration: {
        ...item.configuration,
        params: { ...item.configuration.params, styleChecks: [...checks] },
      },
    }));
  }

  // Prompts.
  /** Whether the saved item is the one on screen, so its prompt is what the teacher is reading. */
  private matchesSaved(item: GradingPlanItem): boolean {
    const saved = this.stored()?.candidate?.document.items.find(
      candidate => candidate.itemId === item.itemId,
    );
    return (
      !!saved &&
      saved.configuration.label === item.configuration.label &&
      saved.configuration.description === item.configuration.description
    );
  }

  /** The AI items of the plan on screen, whose prompts the teacher reviews together. */
  private readonly reviewItems = computed(() =>
    (this.draft()?.items ?? []).filter(item => item.source === 'NON_DETERMINISTIC'),
  );

  /**
   * The saved prompt of the plan, waiting for approval or already approved: shown only once every AI
   * item on screen and the rules are the saved ones, so what is read is what would be (or was)
   * approved. Anything else is the draft.
   */
  readonly showReview = computed(
    () =>
      this.savedHasAi() &&
      this.reviewItems().length > 0 &&
      this.reviewItems().every(item => this.matchesSaved(item)) &&
      (this.draft()?.promptInstructions ?? null) ===
        (this.stored()?.candidate?.document.promptInstructions ?? null),
  );
  /** The saved plan has criteria the AI grades, so it has a saved prompt: waiting for approval or approved. */
  private readonly savedHasAi = computed(
    () =>
      this.stored()?.candidate?.document.items.some(item => item.source === 'NON_DETERMINISTIC') ??
      false,
  );
  /**
   * The prompt panel: the saved prompt to approve, or the draft while it is being written. It is
   * shown only when its own sidebar row is selected, so a deterministic item never displays it.
   */
  readonly showPromptPanel = computed(
    () => this.activeKey() === PROMPT_KEY && (this.showReview() || this.showDraftPreview()),
  );

  /** An edit of the base rules of the prompt, made in the prompt itself. */
  changePromptInstructions(text: string | null): void {
    const draft = this.draft();
    if (draft && !this.saving()) this.edit({ ...draft, promptInstructions: text });
  }

  /** The prompts of the AI items, in the order of the plan. */
  readonly reviewEntries = computed<readonly PlanPromptEntry[]>(() =>
    this.reviewItems().flatMap(
      item => this.prompts().find(entry => entry.itemId === item.itemId) ?? [],
    ),
  );

  /** The weight of each AI item in the plan, which the review shows instead of its own 100 %. */
  readonly reviewWeights = computed<ReadonlyMap<string, number>>(
    () => new Map(this.reviewItems().map(item => [item.itemId, item.weight])),
  );

  /** The AI criteria of the plan, so a draft preview also shows what the model will grade. */
  readonly promptCriteria = computed(() =>
    this.reviewItems().map(item => ({
      itemId: item.itemId,
      label: item.configuration.label || item.itemId,
      description: item.configuration.description,
      weight: item.weight,
    })),
  );

  // Live preview of the prompts of the plan being edited, before anything is saved.
  readonly draftPrompts = signal<readonly PlanPromptEntry[]>([]);
  readonly draftLoading = signal(false);
  readonly draftFailed = signal(false);
  private draftRequest: Subscription | null = null;
  private draftTimer: ReturnType<typeof setTimeout> | null = null;

  /** The prompt of the plan being edited is shown while there is no saved prompt to approve. */
  readonly showDraftPreview = computed(
    () => this.activeView() === 'edit' && this.reviewItems().length > 0 && !this.showReview(),
  );

  /** Asks for the prompts of the draft now. */
  refreshDraftPrompts(): void {
    const draft = this.draft();
    this.draftRequest?.unsubscribe();
    if (!draft || this.reviewItems().length === 0) {
      this.draftPrompts.set([]);
      this.draftLoading.set(false);
      this.draftFailed.set(false);
      return;
    }
    this.draftLoading.set(true);
    this.draftFailed.set(false);
    this.draftRequest = this.service.previewPrompts(this.challengeId(), draft).subscribe({
      next: entries => {
        this.draftPrompts.set(entries);
        this.draftLoading.set(false);
      },
      error: () => {
        this.draftLoading.set(false);
        this.draftFailed.set(true);
      },
    });
  }

  retryPrompts(): void {
    this.loadPrompts(this.challengeId(), this.stored());
  }

  /** Approves the plan prompt once: the backend approves every pending criterion in one transaction. */
  approvePrompts(entries: readonly PlanPromptEntry[]): void {
    if (this.approving() !== null || entries.length === 0) return;
    if (!this.showReview()) {
      // A draft has nothing saved to approve: one request saves the plan and approves what it renders.
      this.saveChanges({ approvePrompts: true });
      return;
    }
    const challengeId = this.challengeId();
    const planVersionId = entries[0].planVersionId;
    this.approving.set(entries[0].itemId);
    this.service.approveAllPrompts(challengeId, planVersionId).subscribe({
      next: state => {
        this.applyReadState(state);
        this.toast.success(this.i18n.t('rubricAuthoring.gradingPlan.prompt.approvedToast'));
      },
      error: (error: unknown) => {
        // A frontend deployed before the backend does not know the one-call endpoint: approve the
        // same entries with the per-item contract instead of leaving the teacher stuck.
        if (this.unknownOneCallEndpoint(error)) {
          this.approveOneByOne(entries);
          return;
        }
        this.finishApprovalFailure(challengeId);
      },
    });
  }

  /**
   * The backend answered that the one-call route does not exist (an older deployment), not that
   * the challenge or the plan is missing. The backend names an unknown route with
   * `ROUTE_NOT_FOUND`; a real 404 carries `PRACTICAL_CHALLENGE_NOT_FOUND` or another code.
   */
  private unknownOneCallEndpoint(error: unknown): boolean {
    if (!(error instanceof GradingPlanWriteError)) return false;
    if (error.status === 405) return true;
    if (error.status !== 404) return false;
    const marker = (error.code ?? error.type ?? '')
      .split('/')
      .pop()
      ?.toUpperCase()
      .replaceAll('-', '_');
    return marker === 'ROUTE_NOT_FOUND';
  }

  /** Compatibility path for an older backend: approves each prompt with its exact identity and hash. */
  private approveOneByOne(entries: readonly PlanPromptEntry[]): void {
    const challengeId = this.challengeId();
    this.approving.set(entries[0].itemId);
    concat(
      ...entries.map(entry =>
        defer(() =>
          this.service.approvePrompt(challengeId, entry.planVersionId, entry.itemId, entry.prompt),
        ),
      ),
    )
      .pipe(
        toArray(),
        switchMap(() => this.service.read(challengeId)),
      )
      .subscribe({
        next: state => {
          this.applyReadState(state);
          this.toast.success(this.i18n.t('rubricAuthoring.gradingPlan.prompt.approvedToast'));
        },
        error: () => this.finishApprovalFailure(challengeId),
      });
  }

  /** Reports a failed approval and reads the prompts and the plan again, never retrying the same answer. */
  private finishApprovalFailure(challengeId: string): void {
    this.approving.set(null);
    this.toast.error(this.i18n.t('rubricAuthoring.gradingPlan.prompt.approveError'));
    this.loadPrompts(challengeId, this.stored());
    this.service.read(challengeId).subscribe({ next: state => this.applyReadState(state) });
  }

  /** The saved plan was read again: take it, but keep the edits made meanwhile. */
  private applyReadState(state: GradingPlanState): void {
    // Reading the plan gives the saved resource a new object identity. Keep any edits made before
    // or during the request instead of letting linkedSignal reset the draft.
    const currentDraft = this.draft();
    const hasPendingEdits = this.isDirty();
    this.approving.set(null);
    this.state.set(state);
    if (hasPendingEdits && currentDraft) this.draft.set(currentDraft);
  }

  // Helpers for the template.
  itemKey(itemId: string): string {
    return planItemKey(itemId);
  }

  issuesOfItem(index: number): readonly PlanIssue[] {
    return this.issues().filter(issue => issue.target === 'item' && issue.index === index);
  }

  thresholdError(): string {
    const issue = this.issues().find(candidate => candidate.target === 'threshold');
    return issue ? planIssueText(this.i18n, issue) : '';
  }

  /** The value of the threshold field: empty while it holds no number. */
  thresholdText(): string {
    const value = this.draft()?.passingThreshold;
    return value === undefined || Number.isNaN(value) ? '' : String(value);
  }

  /** The candidate the next save starts from: the one the backend holds after a conflict. */
  private expectedCandidateId(): string | null {
    const latest = this.conflict();
    return (latest ? latest.candidate : this.stored()?.candidate)?.planVersionId ?? null;
  }

  private clearConflict(): void {
    this.conflict.set(null);
    this.conflictNotice.set(false);
  }

  private usedIds(): readonly string[] {
    return (this.draft()?.items ?? []).map(item => item.itemId);
  }

  private append(item: GradingPlanItem): void {
    const draft = this.draft();
    if (!draft || this.full()) return;
    this.edit({ ...draft, items: [...draft.items, item] });
    this.selectedKey.set(planItemKey(item.itemId));
    this.addOpen.set(false);
  }

  private updateItem(index: number, change: (item: GradingPlanItem) => GradingPlanItem): void {
    const draft = this.draft();
    if (!draft) return;
    this.edit({
      ...draft,
      items: draft.items.map((item, position) => (position === index ? change(item) : item)),
    });
  }

  /** Every edit by hand clears what the backend said about the previous version of the draft. */
  private edit(next: GradingPlanDocument): void {
    if (this.languageLocked()) return;
    this.draft.set(next);
    this.clearSimulation();
    this.serverIssues.set([]);
    this.rejectedAsWhole.set(false);
    this.presetKey.set(CUSTOM_PRESET_KEY);
  }

  private whereOf(draft: GradingPlanDocument, issue: PlanIssue): string {
    if (issue.target === 'item' && issue.index !== null) {
      const item = draft.items[issue.index];
      if (!item) return '';
      return item.refType === 'DIMENSION'
        ? this.i18n.t(`rubricAuthoring.dimensions.${item.refId.toLowerCase()}`)
        : item.configuration.label || this.i18n.t('rubricAuthoring.plan.untitled');
    }
    if (issue.target === 'section') return this.i18n.t('rubricAuthoring.plan.instructions');
    if (issue.target === 'threshold') return this.i18n.t('rubricAuthoring.plan.approveTitle');
    return '';
  }

  private loadPrompts(challengeId: string, stored: GradingPlanState | undefined): void {
    this.promptRequest?.unsubscribe();
    const version = stored?.candidate?.planVersionId;
    this.promptsFailed.set(false);
    const hasAi = stored?.candidate?.document.items.some(
      item => item.source === 'NON_DETERMINISTIC',
    );
    if (!version || !hasAi) {
      this.prompts.set([]);
      this.promptsLoading.set(false);
      return;
    }
    this.promptsLoading.set(true);
    this.promptRequest = this.service.prompts(challengeId, version).subscribe({
      next: entries => {
        this.prompts.set(entries);
        this.promptsLoading.set(false);
      },
      error: () => {
        this.promptsLoading.set(false);
        this.promptsFailed.set(true);
      },
    });
  }

  private handleSaveError(error: unknown): void {
    if (error instanceof GradingPlanWriteError && error.isConflict) {
      // The candidate changed meanwhile: the edits stay and the teacher chooses what to do.
      this.service.read(this.challengeId()).subscribe({
        next: latest => {
          this.conflict.set(latest);
          this.conflictNotice.set(true);
          this.toast.warning(this.i18n.t('rubricAuthoring.gradingPlan.conflict'));
        },
        error: () => this.toast.error(this.i18n.t('rubricAuthoring.saveError')),
      });
      return;
    }
    // A refused plan is explained once, on the form: the summary callout and the marked fields,
    // or the callout of a plan rejected as a whole. No toast repeats them.
    if (error instanceof GradingPlanWriteError && error.issues.length > 0) {
      this.serverIssues.set(locateServerIssues(error.issues));
      return;
    }
    if (error instanceof GradingPlanWriteError && error.isSemantic) {
      this.rejectedAsWhole.set(true);
      return;
    }
    // The backend text never reaches the toast: say it in our own words.
    this.toast.error(
      this.i18n.t(
        error instanceof GradingPlanWriteError && error.status === 403
          ? 'llmGradingRubric.errors.forbidden'
          : 'rubricAuthoring.saveError',
      ),
    );
  }
}
