import { Location, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, type UrlTree } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCheckbox,
  GenericConfirmModal,
  GenericDrawer,
  GenericDisclosure,
  GenericDropdown,
  GenericEmptyState,
  GenericIconButton,
  GenericSwitch,
  GenericInput,
  GenericModal,
  GenericPageLoading,
  GenericSearchField,
  GenericSelect,
  type GenericMenuItem,
  type GenericRadioOption,
  type GenericSegmentedOption,
  type GenericSelectOption,
  type GenericTabItem,
} from '@2026-p4-fe/ui';

import type { LeaveConfirmable } from '../../../../core/guards/unsaved-changes.guard';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ApiError } from '../../../../core/models/problem-details.model';
import { injectCourseName } from '../../data-access/course-name';
import { CohortGroupsService } from '../../../courses/data-access/cohort-groups.service';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { SectionsService } from '../../../courses/data-access/sections.service';
import type { SectionResponse } from '../../../courses/data-access/section.models';
import {
  SectionFormModalComponent,
  type SectionFormValue,
} from '../../../courses/ui/section-form-modal/section-form-modal.component';
import { SectionDeleteConfirmModalComponent } from '../../../courses/ui/section-delete-confirm-modal/section-delete-confirm-modal.component';
import { CourseContentService } from '../../../courses/data-access/course-content.service';
import type {
  CourseContent,
  SectionContentPublishRequest,
} from '../../../courses/data-access/course-content.models';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { ToastService } from '../../../../core/services/toast.service';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import {
  CREATED_CHALLENGE_STATE_KEY,
  type CreatedChallengeForNode,
} from '../../../challenges/utils/challenge-authoring-context.util';
import { roadmapsVisibleToGroup } from '../../data-access/course-roadmaps/course-roadmaps.models';
import { CourseRoadmapsService } from '../../data-access/course-roadmaps/course-roadmaps.service';
import { ChallengePoolStore } from '../../data-access/challenge-pool/challenge-pool.store';
import { CourseParametersStore } from '../../data-access/course-parameters/course-parameters.store';
import {
  NodeDraftStorage,
  type NodeWizardDraft,
} from '../../data-access/node-draft/node-draft.storage';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import {
  CATALOG_RELATION_LABEL_KEY,
  CREATEABLE_RELATION_TYPES,
  RELATION_LINE_STYLE,
  isCatalogRelationType,
  validateGraphConnection,
} from '../../data-access/roadmap/generic-graph.models';
import type {
  Activity,
  CatalogRelationType,
  PrerequisiteMode,
  RuleGroup,
  RuleNode,
  Section,
} from '../../data-access/roadmap/roadmap.models';
import {
  isEditableActivity,
  sortOrderOf,
  withSubsections,
} from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { RoadmapGraphViewService } from '../../data-access/roadmap-http/graph-view.service';
import type { Biome } from '../../data-access/roadmap/biomes';
import type { NodeShape } from '../../domain/map-layout/map-layout';
import { RoadmapApiError } from '../../data-access/roadmap-http/http-roadmap.adapter';
import {
  editorGraphEdgesOf,
  editorNodesOf,
  editorActivitiesByIdOf,
  editorNodesByIdOf,
  editorCanvasUnitsOf,
  editorCanvasRelationsOf,
  editorOwnerRelationRowsOf,
  editorRelationsOf,
  editorRegionLinksOf,
  editorSelectedUnitOf,
  savedNodeRuleOf,
  visibleEditorRelations,
  type EditorNode,
  type EditorRelation,
  type EditorRelationFilter,
} from '../../domain/graph-editor-projection';
import {
  describePrerequisiteRejection,
  prerequisitePolicy,
  type PrerequisiteRejection,
  type PrerequisiteVerdict,
} from '../../domain/prerequisite-policy';
import {
  addEmptyDraftGroup,
  applyCandidateBatch,
  canvasVerdictOf,
  dissolveDraftGroup,
  draftFromRule,
  draftHasGroup,
  draftLeafIds,
  draftToRule,
  invalidDraftLeafIds,
  invalidMinXpGroupIds,
  removeDraftLeaf,
  requirementCanvasOf,
  requirementGroupViews,
  requirementItemsOf,
  requirementSummary,
  setDraftMinXp,
  setDraftOp,
  type RequirementDraft,
} from '../../domain/requirement-picker';
import { nodeMoveViolations } from '../../domain/semantic-move';
import { roadmapErrorMessage } from '../../data-access/roadmap/roadmap-error-message';
import { isSectionManagedInCourses } from '../../domain/section-ownership';
import { isRuleGroup, ruleLeavesTyped, validateRule } from '../../domain/rule-tree';
import {
  editedNodeFromEditor,
  hasMandatoryChoice,
} from '../../ui/entity-editor-dialog/editor-mappers';
import {
  EntityEditorDialogComponent,
  type EditorResult,
} from '../../ui/entity-editor-dialog/entity-editor-dialog.component';
import { prerequisiteOptionsOf } from '../../domain/prerequisite-options';
import { nodeRuleCandidates } from '../../domain/unlock-rules';
import { ITEM_EFFECTS } from '../../data-access/roadmap/roadmap.models';
import {
  CatalogManageService,
  mapOffer,
} from '../../../marketplace/data-access/catalog-manage.service';
import { BIOME_LABEL, NODE_TYPE_LABEL } from '../../ui/labels';
import { isLandmarkType, nodeGlyphOf, regionThemeOf } from '../../domain/region-theme';
import {
  LearningMapCanvasComponent,
  type LearningMapConnection,
  type LearningMapConnectionRequest,
  type LearningMapConnectionValidation,
  type LearningMapCreateRequest,
  type LearningMapEndpoint,
  type LearningMapRelation,
  type LearningMapUnit,
} from '../../ui/learning-map-canvas/learning-map-canvas.component';
import {
  NodeConnectionsComponent,
  type NodeConnectionRow,
} from '../../ui/node-connections/node-connections.component';
import {
  NodeInspectorComponent,
  type FooterStatus,
  type InspectorConnection,
  type NodeInspectorTab,
  type UnlockChoice,
} from '../../ui/node-inspector/node-inspector.component';
import {
  CreateTypeChooserComponent,
  type CreateChoice,
} from '../../ui/create-type-chooser/create-type-chooser.component';
import {
  NodeCreationWizardComponent,
  type NodeWizardResult,
  type SectionWizardResult,
} from '../../ui/node-creation-wizard/node-creation-wizard.component';
import {
  GraphStructureTreeComponent,
  type GraphTreeSelection,
} from '../../ui/graph-structure-tree/graph-structure-tree.component';
import {
  GraphOverviewPanelComponent,
  type GraphOverviewCounts,
  type GraphOverviewReviewItem,
} from '../../ui/graph-overview-panel/graph-overview-panel.component';
import { PendingRelationInspectorComponent } from '../../ui/pending-relation-inspector/pending-relation-inspector.component';
import { RelationInspectorComponent } from '../../ui/relation-inspector/relation-inspector.component';
import { GraphEditorSession, type SaveState } from './graph-editor-session';

/** Id of the root group of a rule. */
const ROOT_GROUP = 0;
/** Value of «Todas las unidades» in the popover's unit filter: no unit is filtered out. */
const ALL_UNITS = 'all';
/** Name limits of the «Datos» tab, after trimming. */
const NAME_MIN = 3;
/** Also the `maxlength` of the name input and of a relation's own label (`nameMax`). */
const NAME_MAX = 80;
/** Rows shown by the requirement search before asking to refine it. */
const PICKER_LIMIT = 30;
/**
 * Requirements (prerequisites and subgroups) listed before «+ N más». The node inspector's
 * «Mostrar menos» link checks the same 3 literally.
 */
const REQUIREMENT_ROWS = 3;

/**
 * Toolbar «Seleccionar / Relacionar». In `connect` each card shows a drag handle and a press on a
 * card relates instead of selecting it.
 */
type EditorMode = 'select' | 'connect';
/**
 * Case- and accent-insensitive text for the requirement search, applied to both the query and
 * each row's «name type · unit» text.
 */
function searchable(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * A draft that asks for nothing: no requirement and no positive minimum XP. `null` (no node)
 * counts as open too. An open draft reads as whatever the teacher picked in «¿Cómo se
 * desbloquea?»; any other reads «Con requisitos».
 */
function isOpenDraft(draft: RequirementDraft | null): boolean {
  return !draft || (draft.operands.length === 0 && !(Number(draft.minXpText) > 0));
}

/** One type a pending relation could take, with its sentence and why it is refused. */
interface RelationOption {
  /** Catalog type the relation would be created with. */
  readonly type: CatalogRelationType;
  /** Translated type name: the quick picker's button and the inspector's select option. */
  readonly label: string;
  /** What the relation would mean with both names («B requiere A»), shown when allowed. */
  readonly sentence: string;
  /**
   * Whether it can be created now: the prerequisite policy (REQUIRES) or the relation validator
   * (informational types) accepts it, and it is not a duplicate.
   */
  readonly allowed: boolean;
  /** Why it is refused, shown in place of the sentence; empty when allowed. */
  readonly reason: string;
}

/** Types offered right at the drop; every createable type stays in «Más opciones…». */
const QUICK_RELATION_TYPES: readonly CatalogRelationType[] = [
  'REQUIRES',
  'RECOMMENDS',
  'RELATED_TO',
];

/** A connection drawn on the map, waiting for its type and confirmation. */
interface PendingConnection {
  /** Card the drag started on: the prerequisite side of a REQUIRES. */
  readonly from: string;
  /** Card it was dropped on: for a REQUIRES, the dependent node that owns the rule. */
  readonly to: string;
}

/**
 * Learning map editor (`teacher/course/:id/graph`): every unit of the course as a region, every
 * node as a card and every relation as an arrow on the learning map canvas, with a contextual
 * inspector on the right. The inspector shows, in this order of priority, a relation being
 * created («Más opciones…»), the selected relation, the selected unit or the selected node (tabs
 * «Datos» and «Desbloqueo» with a fixed footer).
 *
 * The rule tree is authoritative. REQUIRES arrows are a projection of saved rules; editing happens
 * on a draft kept per node, so changing the selected node never discards work. «Guardar» sends the
 * active node's draft and only a confirmed response clears it. Candidates come from the shared
 * prerequisite policy (no display-order restriction) and are applied all or nothing to the active
 * group. A `requires` connection drawn on the map adds a leaf to the target's draft; an
 * informational one is saved at once with its own command. Invalid saved prerequisites stay
 * visible and removable, and block the save until removed. Leaving with rule drafts asks to
 * discard them or stay.
 *
 * This page is the container: it coordinates the session, the store, the policy calls,
 * the announcements, focus and routing. Each inspector view is presentational and only renders
 * what it gets and emits intents: `app-pending-relation-inspector` («Nueva relación»),
 * `app-relation-inspector`, `app-node-inspector` (tabs and footer, with the «+ Agregar»
 * `app-requirement-popover` inside) and `app-node-connections`, projected into the node view's
 * head. The unit view and the quick type picker on the map stay in this template.
 *
 * The canvas replaced the kit's `GenericCurriculumGraph`, which has no regions, typed or parallel
 * edges or edge selection (docs/roadmap/ui-kit-issues-draft.md). Behaviour is described in
 * docs/roadmap/learning-map-editor.md and docs/roadmap/learning-map-inspector.md.
 */
@Component({
  selector: 'app-graph-editor-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    OverlayFocusDirective,
    ErrorStateComponent,
    EntityEditorDialogComponent,
    SectionFormModalComponent,
    SectionDeleteConfirmModalComponent,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCheckbox,
    GenericConfirmModal,
    GenericDrawer,
    GenericDisclosure,
    GenericDropdown,
    GenericEmptyState,
    GenericIconButton,
    GenericInput,
    GenericSwitch,
    GenericModal,
    GenericPageLoading,
    GenericSearchField,
    GenericSelect,
    LearningMapCanvasComponent,
    NodeConnectionsComponent,
    NodeInspectorComponent,
    CreateTypeChooserComponent,
    NodeCreationWizardComponent,
    NgTemplateOutlet,
    GraphStructureTreeComponent,
    GraphOverviewPanelComponent,
    PendingRelationInspectorComponent,
    RelationInspectorComponent,
    RouterLink,
    TPipe,
  ],
  providers: [GraphEditorSession, ChallengePoolStore, CourseParametersStore],
  templateUrl: './graph-editor-page.component.html',
  styleUrl: './graph-editor-page.component.css',
  host: {
    '(window:resize)': 'measureWorkspace()',
    '(keydown.escape)': 'cancelPickMode()',
    '(window:keydown)': 'onPanelKeydown($event)',
  },
})
export class GraphEditorPageComponent implements LeaveConfirmable {
  /** Translates every label, option, sentence and announcement of the page. */
  private readonly i18n = inject(I18nPort);
  /** The page's own element: the root of the focus queries of `focusAfterRender`. */
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** Lets `afterNextRender` run from event handlers, outside an injection context. */
  private readonly injector = inject(Injector);
  /**
   * The open course's roadmap and every command this page sends (node edit, rule save,
   * informational relations). Public for the template's loading and error states and its retry.
   */
  readonly store = inject(RoadmapStore);
  private readonly session = inject(GraphEditorSession);
  private readonly nodeDraftStorage = inject(NodeDraftStorage);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly challenges = inject(ChallengesService);
  private readonly permissions = inject(PermissionsService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly contents = inject(CourseContentService);
  private readonly coursesSections = inject(SectionsService);
  readonly contentUploading = signal(false);
  readonly contentUploadError = signal<string | null>(null);
  readonly uploadedContent = signal<CourseContent | null>(null);
  readonly challengePoolStore = inject(ChallengePoolStore);
  /** Effective PAR-01/PAR-13/PAR-20 of the cohort, handed to the node editors. */
  readonly courseParameters = inject(CourseParametersStore);
  /** The pool is only read once an editor that offers challenges opens. */
  private readonly enablePoolOnEditor = effect(() => {
    if (this.creationContext() || this.editingNode()) {
      untracked(() => this.challengePoolStore.enable());
    }
  });
  private readonly itemCatalog = inject(CatalogManageService).catalogResource(
    () => this.store.courseCohortId() ?? undefined,
  );
  readonly itemOffers = computed(() =>
    this.itemCatalog.error() ? [] : (this.itemCatalog.value() ?? []).map(mapOffer),
  );
  readonly canAuthorChallenges = computed(() => this.permissions.can('authorChallenges'));
  readonly challengeAuthoring = signal(false);
  readonly wizardDraft = signal<NodeWizardDraft | null>(null);
  private readonly toast = inject(ToastService);
  /** Kind picked in the type chooser; empty while the chooser is still open. */
  readonly creationKind = signal('');
  readonly creatingSection = computed(
    () => this.creationKind() === 'section' || this.creationKind() === 'subsection',
  );
  /** Course name for the top bar subtitle. */
  readonly courseName = injectCourseName(() => this.courseCohortId());
  readonly courseLink = computed(() => ['/courses', this.courseCohortId(), 'general']);
  /** Any save in flight: the top bar reads «Guardando…» until it settles. */
  readonly saving = computed(
    () =>
      !!this.savingOwner() ||
      this.creationSaving() ||
      this.editingNodeSaving() ||
      this.dataSaving(),
  );
  readonly materialsOf = (id: string): ReturnType<RoadmapStore['materialChoicesOf']> =>
    this.store.materialChoicesOf(id);
  /** Gives the course id (on the parent route) and the `?node=` entry point. */
  private readonly route = inject(ActivatedRoute);

  /** Course of the parent editor route; the store is opened by it, this keeps a direct link working. */
  readonly courseCohortId = toSignal(
    (this.route.parent ?? this.route).paramMap.pipe(map(params => params.get('id') ?? '')),
    { initialValue: (this.route.parent ?? this.route).snapshot.paramMap.get('id') ?? '' },
  );

  private readonly roadmapsApi = inject(CourseRoadmapsService);
  private readonly roadmaps = this.roadmapsApi.listResource(this.courseCohortId);
  readonly creatingRoadmap = signal(false);
  readonly createRoadmapFailed = signal(false);

  /** A course with no map yet: creates its primary roadmap, then reads it; the editor syncs the units. */
  createCourseRoadmap(): void {
    const courseId = this.courseCohortId();
    if (!courseId || this.creatingRoadmap()) return;
    this.creatingRoadmap.set(true);
    this.createRoadmapFailed.set(false);
    this.roadmapsApi.create(courseId, this.i18n.t('graphEditor.missing.defaultName')).subscribe({
      next: () => {
        this.creatingRoadmap.set(false);
        this.roadmaps.reload();
        this.store.reload();
      },
      error: () => {
        this.creatingRoadmap.set(false);
        this.createRoadmapFailed.set(true);
      },
    });
  }
  private readonly groupsResource = inject(CohortGroupsService).listGroups(
    () => this.courseCohortId() || undefined,
  );
  private readonly routeContext = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  /** The group in the address, or the only group of the course. */
  readonly selectedGroupId = computed(() => {
    const groups = this.commissionOptions();
    return this.routeContext().get('group') ?? (groups.length === 1 ? groups[0].value : '');
  });
  readonly commissionOptions = computed<GenericSelectOption[]>(() => {
    const groups = (this.groupsResource.error() ? [] : (this.groupsResource.value() ?? [])).map(
      group => ({ value: group.id, label: group.name }),
    );
    // With a single group there is no "all commissions" choice, and the selector stays hidden.
    return groups.length === 1
      ? groups
      : [{ value: '', label: this.i18n.t('graphEditor.context.allCommissions') }, ...groups];
  });
  readonly visibleRoadmaps = computed(() =>
    roadmapsVisibleToGroup(
      this.roadmaps.error() ? [] : (this.roadmaps.value() ?? []),
      this.selectedGroupId() || null,
    ),
  );
  readonly hasNoVisibleRoadmaps = computed(
    () =>
      !!this.selectedGroupId() &&
      !this.roadmaps.isLoading() &&
      !this.roadmaps.error() &&
      this.visibleRoadmaps().length === 0,
  );
  readonly roadmapOptions = computed<GenericSelectOption[]>(() => {
    const options = this.visibleRoadmaps().map(roadmap => ({
      value: roadmap.roadmapId,
      label: roadmap.name,
    }));
    const activeId = this.activeRoadmapId();
    if (activeId && !options.some(option => option.value === activeId)) {
      const name = this.activeRoadmapName();
      if (name) options.push({ value: activeId, label: name });
    }
    return options;
  });
  readonly primaryRoadmapId = computed(() => {
    const roads = this.roadmaps.value() ?? [];
    return roads.find(roadmap => roadmap.isPrimary)?.roadmapId ?? roads[0]?.roadmapId ?? '';
  });
  readonly activeRoadmapId = computed(
    () => this.routeContext().get('roadmap') ?? this.primaryRoadmapId(),
  );
  readonly activeRoadmapName = computed(
    () =>
      (this.roadmaps.value() ?? []).find(roadmap => roadmap.roadmapId === this.activeRoadmapId())
        ?.name ??
      this.store.roadmap()?.name ??
      '',
  );
  readonly commissionLabel = computed(() => {
    const id = this.selectedGroupId() || this.store.selectedGroupId();
    return id
      ? (this.groupsResource.value()?.find(group => group.id === id)?.name ??
          this.store.availableGroups().find(group => group.id === id)?.name ??
          id)
      : this.i18n.t('graphEditor.context.allCommissions');
  });

  async onRoadmapChange(id: string): Promise<void> {
    if (
      !id ||
      id === this.activeRoadmapId() ||
      !this.visibleRoadmaps().some(roadmap => roadmap.roadmapId === id)
    )
      return;
    // Only the commission in the address travels: the course's single group is implicit.
    await this.navigateContext(id, this.routeContext().get('group') ?? '');
  }

  async onCommissionChange(groupId: string): Promise<void> {
    const visible = roadmapsVisibleToGroup(this.roadmaps.value() ?? [], groupId || null);
    const fallback =
      visible.find(roadmap => roadmap.roadmapId === this.activeRoadmapId()) ??
      visible.find(roadmap => roadmap.isPrimary) ??
      visible[0];
    await this.navigateContext(fallback?.roadmapId ?? '', groupId);
  }

  private async navigateContext(id: string, groupId: string): Promise<void> {
    const changesRoadmap = !!id && id !== this.activeRoadmapId();
    if (changesRoadmap && !(await this.canLeave())) {
      this.restoreContextControls();
      return;
    }
    const navigated = await this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        group: groupId || null,
        roadmap: id && id !== this.primaryRoadmapId() ? id : null,
        ...(changesRoadmap ? { node: null } : {}),
      },
      queryParamsHandling: 'merge',
    });
    if (!navigated) {
      this.restoreContextControls();
      return;
    }
    if (changesRoadmap) this.resetRoadmapContext();
  }

  private restoreContextControls(): void {
    this.host.nativeElement
      .querySelectorAll<HTMLSelectElement>('.context-select select')
      .forEach(select => {
        select.value = select.closest('.roadmap-select')
          ? this.activeRoadmapId()
          : this.selectedGroupId();
      });
  }

  private resetRoadmapContext(): void {
    this.selectedId.set(null);
    this.selectedUnitId.set(null);
    this.selectedRelationKey.set(null);
    this.creationContext.set(null);
    this.creationKind.set('');
    this.wizardDraft.set(null);
    this.pickOwner.set(null);
    this.batchActive.set(false);
    this.batchSources.set([]);
    this.batchTarget.set(null);
    this.pickerOpen.set(false);
    this.cancelPending(false);
    this.contextualPanelOpen.set(false);
  }

  readonly isOwnRoadmap = computed(() => {
    const selected = this.store.roadmapId();
    const roadmaps = this.roadmaps.value() ?? [];
    const roadmap = selected
      ? roadmaps.find(item => item.roadmapId === selected)
      : roadmaps.find(item => item.isPrimary);
    return roadmap?.sectionSource === 'OWN';
  });

  /** Opens the course in the store and keeps the workspace measured as the page renders. */
  constructor() {
    let previousRoadmap = this.routeContext().get('roadmap');
    effect(() => {
      const roadmap = this.routeContext().get('roadmap');
      if (roadmap !== previousRoadmap) {
        previousRoadmap = roadmap;
        untracked(() => this.resetRoadmapContext());
      }
    });
    // A no-op when the course editor shell already opened this course; a direct link opens it.
    effect(() => {
      const course = this.courseCohortId();
      if (course)
        untracked(() => {
          this.store.ensureOpen(course);
          // The write role decides whether «Nueva sección» is offered, like in the General view.
          this.cohortContext.loadCohort(course);
        });
    });
    effect(() => {
      const sections = this.store.sections();
      if (sections.length) untracked(() => this.resumeWizard());
    });
    effect(() => {
      const userId = this.tokenStore.userId();
      if (!userId) return;
      untracked(() => this.restorePanelPreferences(userId));
    });
    effect(() => {
      const requested = this.requestedNode();
      const nodes = this.nodes();
      if (
        !this.initialRequestedNodeOpened &&
        requested &&
        nodes.some(node => node.id === requested)
      ) {
        this.initialRequestedNodeOpened = true;
        untracked(() => this.openContextualPanel());
      }
    });
    // After each render where something above the workspace may have changed its height.
    afterRenderEffect(() => {
      this.store.roadmapStatus();
      this.pending();
      this.nodes();
      this.measureWorkspace();
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Workspace: the map fills the window below the tools; the inspector can fold away.
  // ---------------------------------------------------------------------------------------------

  /** The row with the map and the inspector, measured so it fills the window below it. */
  private readonly workspace = viewChild<ElementRef<HTMLElement>>('workspace');
  private readonly graphCanvas = viewChild(LearningMapCanvasComponent);

  /**
   * Height below the tools with room to use the map; the page may scroll on shorter screens.
   * `null` on narrow screens, where the panels use overlays.
   */
  readonly workspaceHeight = signal<number | null>(null);
  readonly structureWidth = signal(this.loadStructureWidth());
  readonly resizingStructure = signal(false);
  private structureDrag: { pointerId: number; startX: number; startWidth: number } | null = null;

  structureMinWidth(): number {
    return this.rootFontSize() * 12;
  }

  structureMaxWidth(): number {
    return Math.max(
      this.structureMinWidth(),
      Math.min(this.rootFontSize() * 32, window.innerWidth * 0.45),
    );
  }

  private rootFontSize(): number {
    return typeof window === 'undefined'
      ? 16
      : Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  }

  private clampStructureWidth(width: number): number {
    if (typeof window === 'undefined') return width;
    return Math.round(
      Math.max(this.structureMinWidth(), Math.min(this.structureMaxWidth(), width)),
    );
  }

  private loadStructureWidth(): number {
    const fallback = this.rootFontSize() * 14.75;
    try {
      const saved = localStorage.getItem('roadmap.graphEditor.structureWidth');
      const width = saved === null ? fallback : Number(saved);
      return this.clampStructureWidth(Number.isFinite(width) && width > 0 ? width : fallback);
    } catch {
      return this.clampStructureWidth(fallback);
    }
  }

  private setStructureWidth(width: number): void {
    const clamped = this.clampStructureWidth(width);
    this.structureWidth.set(clamped);
    try {
      localStorage.setItem('roadmap.graphEditor.structureWidth', String(clamped));
    } catch {
      // Storage may be unavailable in private browsing.
    }
  }

  startStructureResize(event: PointerEvent): void {
    if (event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.structureDrag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: this.structureWidth(),
    };
    this.resizingStructure.set(true);
    event.preventDefault();
  }

  moveStructureResize(event: PointerEvent): void {
    const drag = this.structureDrag;
    if (drag?.pointerId === event.pointerId)
      this.setStructureWidth(drag.startWidth + event.clientX - drag.startX);
  }

  endStructureResize(event: PointerEvent): void {
    if (this.structureDrag?.pointerId !== event.pointerId) return;
    this.structureDrag = null;
    this.resizingStructure.set(false);
    const target = event.currentTarget as HTMLElement;
    if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId);
  }

  onStructureResizeKeydown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    event.stopPropagation();
    this.setStructureWidth(
      this.structureWidth() + (event.key === 'ArrowLeft' ? -1 : 1) * (event.shiftKey ? 64 : 16),
    );
  }

  resetStructureWidth(): void {
    this.setStructureWidth(this.rootFontSize() * 14.75);
  }

  readonly nodeShape = signal<NodeShape>('card');
  readonly nodeShapeOptions = computed<GenericSelectOption[]>(() => [
    { value: 'card', label: this.i18n.t('graphEditor.nodeShape.card') },
    { value: 'circle', label: this.i18n.t('graphEditor.nodeShape.circle') },
  ]);

  setNodeShape(value: string): void {
    if (value !== 'card' && value !== 'circle') return;
    this.nodeShape.set(value);
    this.savePanelPreferences();
    this.announce('graphEditor.nodeShape.changed', {
      shape: this.i18n.t(`graphEditor.nodeShape.${value}`),
    });
  }

  readonly isMobile = signal(
    typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 767px)').matches,
  );
  readonly mobilePanel = signal<'tree' | 'inspector' | null>(null);
  /** On desktop the edge arrows fold each column away; mobile opens them as drawers. */
  readonly treeCollapsed = signal(false);
  readonly sidePanelCollapsed = signal(false);
  readonly treeVisible = computed(() =>
    this.isMobile() ? this.mobilePanel() === 'tree' : !this.treeCollapsed(),
  );
  private readonly contextualPanelOpen = signal(false);
  private initialRequestedNodeOpened = false;
  readonly inspectorOpen = computed(() =>
    this.isMobile() ? this.mobilePanel() === 'inspector' : !this.sidePanelCollapsed(),
  );

  private openContextualPanel(): void {
    this.contextualPanelOpen.set(true);
    if (this.isMobile()) this.mobilePanel.set('inspector');
  }

  closeMobilePanel(panel: 'tree' | 'inspector'): void {
    if (this.mobilePanel() !== panel) return;
    this.mobilePanel.set(null);
    if (panel === 'inspector') this.contextualPanelOpen.set(false);
  }

  private restorePanelPreferences(userId: string): void {
    this.treeCollapsed.set(false);
    this.sidePanelCollapsed.set(false);
    this.nodeShape.set('card');
    try {
      const value = localStorage.getItem(`roadmap.panels.${userId}`);
      if (!value) return;
      const parsed: unknown = JSON.parse(value);
      if (typeof parsed !== 'object' || !parsed) return;
      const state = parsed as Record<string, unknown>;
      if (typeof state['tree'] === 'boolean') this.treeCollapsed.set(state['tree']);
      if (typeof state['side'] === 'boolean') this.sidePanelCollapsed.set(state['side']);
      if (state['nodeShape'] === 'circle') this.nodeShape.set('circle');
    } catch {
      /* Storage can be unavailable. */
    }
  }

  private savePanelPreferences(): void {
    const userId = this.tokenStore.userId();
    if (!userId) return;
    try {
      localStorage.setItem(
        `roadmap.panels.${userId}`,
        JSON.stringify({
          tree: this.treeCollapsed(),
          side: this.sidePanelCollapsed(),
          nodeShape: this.nodeShape(),
        }),
      );
    } catch {
      /* The current session keeps its preference without storage. */
    }
  }

  toggleTreePanel(): void {
    if (this.isMobile()) {
      this.mobilePanel.set(this.mobilePanel() === 'tree' ? null : 'tree');
      return;
    }
    this.treeCollapsed.update(value => !value);
    this.savePanelPreferences();
    this.announce(
      this.treeCollapsed()
        ? 'graphEditor.panels.treeClosedStatus'
        : 'graphEditor.panels.treeOpenStatus',
    );
    this.focusAfterRender(this.treeCollapsed() ? '.tree-toggle' : '.tree-close');
  }

  onPanelKeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.defaultPrevented)
      return;
    const target = event.target instanceof Element ? event.target : null;
    if (
      target?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')
    )
      return;
    if (event.key === '[') {
      event.preventDefault();
      this.toggleTreePanel();
    }
    if (event.key === ']') {
      event.preventDefault();
      this.toggleInspector();
    }
  }

  /**
   * Recomputes `workspaceHeight` on window resize (host listener) and after renders that may move
   * the workspace, accounting for the shell padding and retaining a usable minimum height.
   */
  measureWorkspace(): void {
    this.structureWidth.set(this.clampStructureWidth(this.structureWidth()));
    const mobile = !!window.matchMedia?.('(max-width: 767px)').matches;
    if (mobile !== this.isMobile()) {
      this.isMobile.set(mobile);
      this.mobilePanel.set(null);
    }
    const element = this.workspace()?.nativeElement;
    if (!element) return;
    // Narrow screens use overlay panels and let the page scroll normally.
    if (this.isMobile()) {
      this.workspaceHeight.set(null);
      return;
    }
    const top = element.getBoundingClientRect().top + window.scrollY;
    const main = element.closest('main');
    const bottomPadding = main ? Number.parseFloat(getComputedStyle(main).paddingBottom) || 0 : 0;
    this.workspaceHeight.set(
      Math.max(560, Math.floor(window.innerHeight - top - bottomPadding - 12)),
    );
  }

  /**
   * The inspector's top-right button and the floating «Inspector» button: folds or opens the
   * column by hand, then focuses the button that undoes it, so focus never stays on a hidden
   * element.
   */
  toggleInspector(): void {
    if (this.isMobile()) {
      this.mobilePanel.set(this.mobilePanel() === 'inspector' ? null : 'inspector');
      return;
    }
    const close = this.inspectorOpen();
    this.sidePanelCollapsed.set(close);
    this.contextualPanelOpen.set(false);
    this.savePanelPreferences();
    this.announce(
      close ? 'graphEditor.panels.sideClosedStatus' : 'graphEditor.panels.sideOpenStatus',
    );
    this.focusAfterRender(close ? '.inspector-open' : '.inspector-close');
  }

  // ---------------------------------------------------------------------------------------------
  // Toolbar: presentation state only, never domain state.
  // ---------------------------------------------------------------------------------------------

  /** «Seleccionar / Relacionar»; the canvas shows the drag handles in `connect`. */
  readonly mode = signal<EditorMode>('select');
  /** «Ver»: every relation, only REQUIRES ones or only informational ones. */
  readonly relationFilter = signal<EditorRelationFilter>('all');
  /** «Mostrar relaciones ocultas»: relations saved as not visible are drawn too, marked hidden. */
  readonly showHidden = signal(true);

  /** Options of the «Ver» select. */
  readonly filterOptions = computed<GenericSelectOption[]>(() => [
    { value: 'all', label: this.i18n.t('graphEditor.filter.all') },
    { value: 'requires', label: this.i18n.t('graphEditor.filter.requires') },
    { value: 'info', label: this.i18n.t('graphEditor.filter.info') },
  ]);

  /**
   * Every createable type with its translated name; REQUIRES reads «Requiere · bloquea». The
   * current template does not bind it: the new relation view uses `pendingTypeOptions`.
   */
  readonly relationTypeOptions = computed<GenericSelectOption[]>(() =>
    CREATEABLE_RELATION_TYPES.map(type => ({
      value: type,
      label: this.i18n.t(
        type === 'REQUIRES' ? 'graphEditor.pending.requiresType' : CATALOG_RELATION_LABEL_KEY[type],
      ),
    })),
  );

  /**
   * The mode segmented control; any value other than `connect` means select. Leaving «Relacionar»
   * drops a pending relation without its own announcement, since the mode change is announced.
   */
  setMode(value: string): void {
    const next: EditorMode = value === 'connect' ? 'connect' : 'select';
    this.mode.set(next);
    if (next === 'select') this.cancelPending(false);
    this.announce(
      next === 'connect' ? 'graphEditor.announce.connectOn' : 'graphEditor.announce.connectOff',
    );
  }

  /** The «Ver» select; a value outside the three filters is ignored. */
  setFilter(value: string): void {
    if (value === 'all' || value === 'requires' || value === 'info') this.relationFilter.set(value);
  }

  // ---------------------------------------------------------------------------------------------
  // Graph projection.
  // ---------------------------------------------------------------------------------------------

  /**
   * Every editable node, unit by unit in display order, derived again on each store reload. With
   * none, the page shows the empty callout instead of the map.
   */
  readonly nodes = computed<EditorNode[]>(() => editorNodesOf(this.store.sections()));

  /** Editable nodes by id: names, types, units and mandatory flags. */
  private readonly nodesById = computed(() => editorNodesByIdOf(this.nodes()));

  /**
   * Every saved activity by id, subsections included: the source of saved rules, and of the names
   * of referenced nodes that are not editable.
   */
  private readonly activities = computed(() => editorActivitiesByIdOf(this.store.sections()));

  /**
   * Every relation the editor knows, before the toolbar filter: REQUIRES derived from saved rules,
   * then the informational ones with their own ids. Duplicate checks and selection look here.
   */
  readonly relations = computed<EditorRelation[]>(() =>
    editorRelationsOf(
      this.store.sections(),
      this.store.connections(),
      this.store.roadmap()?.relations ?? [],
    ),
  );

  /**
   * Relations after «Ver» and «Mostrar relaciones ocultas»: what the map draws and «Conexiones»
   * lists. Presentation only; nothing here edits a relation.
   */
  readonly shownRelations = computed(() =>
    visibleEditorRelations(this.relations(), this.relationFilter(), this.showHidden()),
  );

  /**
   * Directed pairs of the shown relations, one per pair (parallel ones collapse here). Read by the
   * specs; the canvas draws `canvasRelations`, which keeps parallel relations apart.
   */
  readonly graphEdges = computed(() => editorGraphEdgesOf(this.shownRelations()));

  /**
   * Bands of the canvas: every unit, empty ones too, with each card's rule in words. A drafted rule
   * wins over the saved one, and `draft` marks the cards with unsaved rule changes.
   */
  readonly canvasUnits = computed<LearningMapUnit[]>(() => {
    const byId = this.nodesById();
    const drafts = this.drafts();
    return editorCanvasUnitsOf(this.store.sections(), byId, regionThemeOf, node => {
      const id = node.id;
      const draft = drafts.get(id) ?? this.savedDraftOf(id);
      return {
        id,
        name: node.name,
        typeLabel: this.typeLabel(node),
        glyph: nodeGlyphOf(node.type),
        landmark: isLandmarkType(node.type),
        optional: !node.mandatory,
        summary: draft
          ? requirementSummary(draft, ref => this.nameOf(ref), this.summaryWords())
          : '',
        draft: drafts.has(id),
      };
    });
  });

  /** Unit rules between regions: they order the regions on the map. */
  readonly regionLinks = computed(() => editorRegionLinksOf(this.store.sections()));

  /** Relations as the canvas draws them: line style, direction and translated label. */
  readonly canvasRelations = computed<LearningMapRelation[]>(() =>
    editorCanvasRelationsOf(
      this.shownRelations(),
      relation => RELATION_LINE_STYLE[relation.type],
      relation => this.i18n.t(CATALOG_RELATION_LABEL_KEY[relation.type]),
      relation => this.relationText(relation),
      label => this.i18n.t('graphEditor.relations.hidden', { text: label }),
    ),
  );

  /** Relations of the active node, listed in its inspector: the keyboard way to every arrow. */
  readonly ownerRelationRows = computed(() =>
    editorOwnerRelationRowsOf(this.relationRows(), this.selectedId()),
  );

  /** «Conexiones» folds away by default; the teacher's choice stays while moving between nodes. */
  readonly connectionsOpen = signal(false);

  /** Arrows that end on the active node: what it needs or what points to it. */
  readonly incomingRows = computed(() => {
    const id = this.selectedId();
    return this.ownerRelationRows()
      .filter(row => row.relation.targetId === id)
      .map(row => this.connectionRow(row.relation, row.relation.sourceId, row.text));
  });

  /** Arrows that leave the active node: what it unlocks or points to. */
  readonly outgoingRows = computed(() => {
    const id = this.selectedId();
    // A relation from the node to itself is already listed once, under «Entrantes».
    return this.ownerRelationRows()
      .filter(row => row.relation.sourceId === id && row.relation.targetId !== id)
      .map(row => this.connectionRow(row.relation, row.relation.targetId, row.text));
  });

  /** A compact row: the other node and the type; the full sentence stays for screen readers. */
  private connectionRow(
    relation: EditorRelation,
    otherId: string,
    text: string,
  ): NodeConnectionRow {
    const own = relation.label?.trim() ? relation.label : '';
    return {
      relation,
      name: this.nameOf(otherId),
      type: own || this.i18n.t(CATALOG_RELATION_LABEL_KEY[relation.type]),
      text,
    };
  }

  /**
   * Region shown in the inspector after its name is pressed on the map. Cleared by selecting a
   * node or an arrow; while set, the canvas highlights the region instead of the node.
   */
  readonly selectedUnitId = signal<string | null>(null);

  /**
   * The unit view: name, biome icon and label, position among the units (from 1) and node count.
   * `null` when nothing is selected or the id is no longer a unit.
   */
  readonly selectedUnit = computed(() => {
    return editorSelectedUnitOf(
      withSubsections(this.store.sections()),
      this.selectedUnitId(),
      regionThemeOf,
      biome => this.i18n.t(BIOME_LABEL[biome].label),
    );
  });

  /**
   * A region's name on the map, and the unit view's back arrow: toggles the unit view. An open
   * relation view closes without moving focus.
   */
  onSelectUnit(unitId: string): void {
    if (this.batchActive()) {
      this.batchCanvasPick({ id: unitId, kind: 'section' });
      return;
    }
    if (this.pickOwner()) {
      this.pickCandidate({ id: unitId, kind: 'section' });
      return;
    }
    this.closeEdgeEditor(false);
    this.selectedUnitId.set(this.selectedUnitId() === unitId ? null : unitId);
    if (this.selectedUnitId()) this.openContextualPanel();
    else this.contextualPanelOpen.set(false);
  }

  readonly editingNodeId = signal<string | null>(null);
  readonly editingNode = computed(() => {
    const node = this.activities().get(this.editingNodeId() ?? '');
    return node && isEditableActivity(node) ? node : null;
  });
  readonly editingNodeSaving = signal(false);
  readonly editingNodeError = signal('');
  readonly deletingNodeId = signal<string | null>(null);
  readonly nodeDeleteError = signal('');
  readonly showNodeDeleteDialog = signal(false);
  readonly nodesByIdForDeletion = computed(() => this.nodesById().get(this.deletingNodeId() ?? ''));
  readonly nodeDependents = computed(() => {
    const id = this.deletingNodeId();
    const ids = new Set(
      this.relations()
        .filter(
          relation =>
            relation.kind === 'requires' &&
            relation.sourceKind !== 'section' &&
            relation.targetKind !== 'section' &&
            relation.sourceId === id &&
            relation.targetId !== id,
        )
        .map(relation => relation.targetId),
    );
    return [...ids]
      .map(dependentId => this.nodesById().get(dependentId))
      .filter((node): node is EditorNode => !!node);
  });
  /** Units whose rule requires the node being deleted: they also lose a requirement. */
  readonly sectionDependents = computed(() => {
    const id = this.deletingNodeId();
    const ids = new Set(
      this.relations()
        .filter(
          relation =>
            relation.kind === 'requires' &&
            relation.sourceKind !== 'section' &&
            relation.targetKind === 'section' &&
            relation.sourceId === id,
        )
        .map(relation => relation.targetId),
    );
    return [...ids]
      .map(unitId => this.store.sectionById(unitId))
      .filter((section): section is Section => !!section);
  });
  /** Everything whose rule needs the node, in the order the deletion dialog lists it. */
  readonly deleteDependents = computed(() => [
    ...this.nodeDependents().map(node => ({
      owner: 'node' as const,
      id: node.id,
      name: node.name,
    })),
    ...this.sectionDependents().map(unit => ({
      owner: 'section' as const,
      id: unit.id,
      name: unit.name,
    })),
  ]);
  /** The node whose editor opened to change its type; its rules stay as they are. */
  private readonly changingNodeId = signal<string | null>(null);
  readonly changingNode = computed(
    () => !!this.editingNodeId() && this.changingNodeId() === this.editingNodeId(),
  );
  readonly nodeMenus = computed<ReadonlyMap<string, GenericMenuItem[]>>(() => {
    this.i18n.lang();
    const menus = new Map<string, GenericMenuItem[]>();
    for (const section of this.allSections()) {
      const nodes = section.activities.filter(isEditableActivity);
      nodes.forEach((node, index) => {
        const ids = [
          'edit',
          'change',
          'move',
          ...(index > 0 ? ['up'] : []),
          ...(index < nodes.length - 1 ? ['down'] : []),
          'delete',
        ];
        menus.set(
          node.id,
          ids.map(id => ({ id, label: this.i18n.t(`graphEditor.nodeActions.${id}`) })),
        );
      });
    }
    return menus;
  });
  readonly editingNodeRule = computed(() => {
    const node = this.editingNode();
    return node ? savedNodeRuleOf(node, this.store.connections()) : undefined;
  });
  readonly editingNodeRuleIds = computed(() => {
    const rule = this.editingNodeRule();
    return rule
      ? ruleLeavesTyped(rule, 'node')
          .filter(leaf => leaf.kind === 'node')
          .map(leaf => leaf.id)
      : [];
  });
  readonly editingNodeOptions = computed(() =>
    prerequisiteOptionsOf(
      this.store.sections(),
      this.store.connections(),
      this.editingNodeId() ?? '',
    ),
  );
  readonly editingNodeCandidates = computed(() =>
    nodeRuleCandidates(this.store.sections(), this.store.connections(), this.editingNodeId() ?? ''),
  );

  nodeAction(request: { id: string; action: string }): void {
    if (
      !this.nodeMenus()
        .get(request.id)
        ?.some(item => item.id === request.action) ||
      this.editingNodeSaving() ||
      this.moveSectionBusy()
    )
      return;
    const node = this.nodesById().get(request.id);
    if (!node) return;
    this.selectedUnitId.set(null);
    this.selectedId.set(request.id);
    this.creationContext.set(null);
    this.editingNodeId.set(null);
    if (request.action !== 'edit' && request.action !== 'change') this.openContextualPanel();
    if (request.action === 'edit' || request.action === 'change') {
      this.changingNodeId.set(request.action === 'change' ? node.id : null);
      this.editingNodeError.set('');
      this.editingNodeId.set(node.id);
      this.store.loadMaterials();
      this.challengePoolStore.reload();
    } else if (request.action === 'delete') {
      this.nodeDeleteError.set('');
      this.deletingNodeId.set(node.id);
      if (this.deleteDependents().length) this.showNodeDeleteDialog.set(true);
      else this.deleteNode();
    } else if (request.action === 'move') {
      this.captureDialogOrigin();
      this.moveSectionError.set('');
      this.moveDialogOpen.set(true);
    } else this.moveSelectedActivity(request.action === 'up' ? -1 : 1);
  }

  cancelNodeEdit(): void {
    if (this.editingNodeSaving()) return;
    const id = this.editingNodeId();
    this.editingNodeId.set(null);
    if (id)
      this.focusAfterRender(`[data-node="${CSS.escape(id)}"], [data-tree-id="${CSS.escape(id)}"]`);
  }

  saveNodeEdit(result: EditorResult): void {
    const current = this.editingNode();
    const owner = this.nodesById().get(current?.id ?? '');
    if (!current || !owner || this.editingNodeSaving()) return;
    this.editingNodeSaving.set(true);
    this.editingNodeError.set('');
    const fail = (): void => {
      this.editingNodeSaving.set(false);
      this.editingNodeError.set(this.i18n.t('graphEditor.nodeActions.saveFailed'));
      this.liveAlert.set(this.editingNodeError());
      this.toast.show('error', this.editingNodeError());
    };
    const finish = (): void =>
      this.store.reloadConfirmed(() => {
        this.editingNodeSaving.set(false);
        this.editingNodeId.set(null);
        this.announce('graphEditor.nodeActions.saved');
        this.focusAfterRender(
          `[data-node="${CSS.escape(current.id)}"], [data-tree-id="${CSS.escape(current.id)}"]`,
        );
      }, fail);
    const saveAi = (): void => {
      if (result.usesAi === undefined || result.usesAi === (current.usesAi ?? false)) finish();
      else this.store.updateAiUsage(current.id, result.usesAi, finish, fail);
    };
    const saveEffects = (): void => {
      const effects = result.allowedItemEffects;
      const previous = current.allowedItemEffects ?? ITEM_EFFECTS;
      if (
        !effects ||
        (effects.length === previous.length && effects.every(effect => previous.includes(effect)))
      )
        saveAi();
      else this.store.updateItemEffects(current.id, effects, saveAi, fail);
    };
    const saveRules = (): void => {
      if (result.ruleIds === undefined) {
        saveEffects();
        return;
      }
      this.store.saveRules(
        current.id,
        {
          mode: result.ruleMode ?? 'AND',
          prerequisiteIds: [...result.ruleIds],
          ...(result.rule ? { rule: result.rule } : {}),
        },
        saveEffects,
        fail,
      );
    };
    const saveAvailability = (): void => {
      if (result.available === undefined || result.available === (current.available ?? true))
        saveRules();
      else this.store.updateAvailability(current.id, result.available, saveRules, fail);
    };
    this.store.editActivity(
      owner.unitId,
      current.id,
      editedNodeFromEditor(result, current),
      saveAvailability,
      fail,
    );
  }

  cancelNodeDelete(): void {
    if (this.editingNodeSaving()) return;
    this.showNodeDeleteDialog.set(false);
    this.deletingNodeId.set(null);
  }

  editNodeDependents(): void {
    const id = this.deletingNodeId();
    const dependents = this.deleteDependents();
    if (!id || !dependents.length || this.editingNodeSaving()) return;
    const back = this.router.createUrlTree([], {
      relativeTo: this.route,
      queryParams: { select: id, roadmap: this.store.roadmapId() },
      queryParamsHandling: 'merge',
    });
    const first = dependents.reduceRight<UrlTree>(
      (next, dependent) =>
        this.router.createUrlTree(
          ['/roadmap/teacher/course', this.courseCohortId(), 'requirements'],
          {
            queryParams: {
              owner: dependent.owner,
              id: dependent.id,
              roadmap: this.store.roadmapId(),
              returnUrl: this.router.serializeUrl(next),
            },
          },
        ),
      back,
    );
    this.showNodeDeleteDialog.set(false);
    void this.router.navigateByUrl(first).then(navigated => {
      if (!navigated) this.showNodeDeleteDialog.set(true);
    });
  }

  deleteNode(): void {
    const id = this.deletingNodeId();
    const node = this.nodesById().get(id ?? '');
    if (!id || !node || this.editingNodeSaving()) return;
    this.editingNodeSaving.set(true);
    this.store.removeActivity(
      node.unitId,
      id,
      () =>
        this.store.reloadConfirmed(
          () => {
            this.editingNodeSaving.set(false);
            this.deletingNodeId.set(null);
            this.showNodeDeleteDialog.set(false);
            this.selectedId.set(null);
            this.announce('graphEditor.nodeActions.deleted');
            this.focusAfterRender(
              `[data-section="${CSS.escape(node.unitId)}"], [data-tree-id="${CSS.escape(node.unitId)}"]`,
            );
          },
          () => {
            this.editingNodeSaving.set(false);
            this.liveAlert.set(this.i18n.t('graphEditor.save.refreshFailed'));
          },
        ),
      error => {
        this.editingNodeSaving.set(false);
        this.nodeDeleteError.set(
          roadmapErrorMessage(
            error,
            this.i18n.t('graphEditor.nodeActions.deleteFailed'),
            this.i18n,
          ),
        );
        this.liveAlert.set(this.nodeDeleteError());
      },
    );
  }

  readonly biomeDialogOpen = signal(false);
  readonly biomeDraft = signal('Forest');
  readonly moveDialogOpen = signal(false);
  private dialogOrigin: HTMLElement | null = null;

  private captureDialogOrigin(): void {
    this.dialogOrigin =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }

  closeEditDialog(kind: 'biome' | 'rename' | 'zone' | 'move'): void {
    if (this.sectionActionBusy() || this.zoneSaving() || this.moveSectionBusy()) return;
    if (kind === 'biome') this.biomeDialogOpen.set(false);
    else if (kind === 'rename') this.renamingSectionId.set(null);
    else if (kind === 'zone') this.zoneFormOpen.set(false);
    else this.moveDialogOpen.set(false);
    const origin = this.dialogOrigin;
    this.dialogOrigin = null;
    afterNextRender(() => origin?.isConnected && origin.focus(), { injector: this.injector });
  }

  readonly sectionActionBusy = signal(false);
  readonly renamingSectionId = signal<string | null>(null);
  readonly sectionNameDraft = signal('');
  readonly deletingSectionId = signal<string | null>(null);
  readonly sectionMenus = computed<ReadonlyMap<string, GenericMenuItem[]>>(() => {
    this.i18n.lang();
    const menus = new Map<string, GenericMenuItem[]>();
    const visit = (sections: readonly Section[], depth: number): void => {
      const siblings = [...sections].sort((a, b) => a.order - b.order);
      siblings.forEach((section, index) => {
        const items: GenericMenuItem[] = [];
        const add = (id: string): void => {
          items.push({ id, label: this.i18n.t(`graphEditor.sectionActions.${id}`) });
        };
        add('biome');
        add('rule');
        if (isSectionManagedInCourses(section) || this.isOwnRoadmap()) {
          if (depth < 5) add('add');
          add('rename');
          add(section.visible === false ? 'show' : 'hide');
          if (index > 0) add('up');
          if (index < siblings.length - 1) add('down');
          add('delete');
        }
        menus.set(section.id, items);
        visit(section.subsections ?? [], depth + 1);
      });
    };
    visit(this.store.sections(), 1);
    return menus;
  });

  sectionAction(request: { id: string; action: string }): void {
    const section = this.store.sectionById(request.id);
    if (
      !section ||
      this.sectionActionBusy() ||
      !this.sectionMenus()
        .get(request.id)
        ?.some(item => item.id === request.action)
    )
      return;
    this.selectedId.set(null);
    this.selectedUnitId.set(request.id);
    this.openContextualPanel();
    if (request.action === 'biome') {
      this.captureDialogOrigin();
      this.biomeDraft.set(section.biome ?? 'Forest');
      this.biomeDialogOpen.set(true);
      return;
    }
    if (request.action === 'rule') {
      this.openSectionRules(section.id);
      return;
    }
    if (section.courseSectionId) {
      this.managedSectionAction(section, request.action);
      return;
    }
    switch (request.action) {
      case 'add':
        this.captureDialogOrigin();
        this.zoneName.set('');
        this.zoneFormOpen.set(true);
        break;
      case 'rename':
        this.captureDialogOrigin();
        this.sectionNameDraft.set(section.name);
        this.renamingSectionId.set(section.id);
        break;
      case 'delete':
        this.deletingSectionId.set(section.id);
        break;
      case 'show':
      case 'hide':
        this.sectionActionBusy.set(true);
        this.store.updateSectionVisibility(
          section.id,
          request.action === 'show',
          () => this.sectionActionComplete(section.id),
          () => this.sectionActionFailed(),
        );
        break;
      case 'up':
      case 'down': {
        const siblings = section.parentSectionId
          ? (this.store.sectionById(section.parentSectionId)?.subsections ?? [])
          : this.store.sections();
        const ordered = [...siblings].sort((a, b) => a.order - b.order);
        const index = ordered.findIndex(item => item.id === section.id);
        const other = index + (request.action === 'up' ? -1 : 1);
        if (index < 0 || other < 0 || other >= ordered.length) return;
        [ordered[index], ordered[other]] = [ordered[other], ordered[index]];
        this.sectionActionBusy.set(true);
        this.store.reorderSections(
          ordered.map(item => item.id),
          () => this.sectionActionComplete(section.id),
          () => this.sectionActionFailed(),
        );
      }
    }
  }

  readonly sectionBiomeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (Object.keys(BIOME_LABEL) as Biome[]).map(value => ({
      value,
      label: this.i18n.t(BIOME_LABEL[value].label),
    }));
  });

  changeSectionBiome(value: string): void {
    const section = this.store.sectionById(this.selectedUnitId() ?? '');
    if (
      !section ||
      this.sectionActionBusy() ||
      !(value in BIOME_LABEL) ||
      value === (section.biome ?? 'Forest')
    )
      return;
    this.sectionActionBusy.set(true);
    this.store.editSection(
      section.id,
      { name: section.name, xpThreshold: section.xpThreshold, biome: value as Biome },
      () => this.sectionActionComplete(section.id, this.biomeDialogOpen() ? 'biome' : undefined),
      () => this.sectionActionFailed(),
    );
  }

  openSectionRules(id: string): void {
    void this.router.navigate([this.unitRulesLink()], {
      queryParams: {
        owner: 'section',
        id,
        returnUrl: this.router.url,
        ...(this.store.roadmapId() ? { roadmap: this.store.roadmapId() } : {}),
      },
    });
  }

  readonly managedEditing = signal<SectionResponse | null>(null);
  readonly managedDeleting = signal<SectionResponse | null>(null);
  readonly managedParent = signal<SectionResponse | null>(null);
  readonly managedError = signal('');
  readonly managedCreating = signal(false);
  private readonly cohortContext = inject(CohortContextFacade);
  /** Same rule as the General view: a write role on a cohort that is not archived. */
  readonly canCreateSections = computed(
    () =>
      this.cohortContext.cohort()?.id === this.courseCohortId() && this.cohortContext.canWrite(),
  );
  private readonly graphViewService = inject(RoadmapGraphViewService);
  /** Bumped after the student-visibility list is saved so the graph answer is read again. */
  private readonly hiddenTypesTick = signal(0);
  /** Relation types the student does not see (HU-65); empty while loading or if the read fails. */
  private readonly hiddenTypes = toSignal(
    toObservable(
      computed(() => ({
        courseCohortId: this.courseCohortId(),
        roadmapId: this.activeRoadmapId() || this.store.roadmapId(),
        groupId: this.selectedGroupId() || null,
        tick: this.hiddenTypesTick(),
      })),
    ).pipe(
      switchMap(({ courseCohortId, roadmapId, groupId }) => {
        if (!courseCohortId) return of<CatalogRelationType[]>([]);
        const read = roadmapId
          ? this.graphViewService.readRoadmapGraph(roadmapId, groupId)
          : this.graphViewService.readCourseGraph(courseCohortId, groupId);
        return read.pipe(
          map(view => view.hiddenTypes),
          catchError(() => of<CatalogRelationType[]>([])),
        );
      }),
    ),
    { initialValue: [] as CatalogRelationType[] },
  );
  /** Folds of the left pane: the structure and the student's relation switches, apart. */
  readonly structureOpen = signal(true);
  readonly relationsOpen = signal(true);
  /** One switch per relation type: on means the student does not see it. */
  readonly relationVisibility = computed(() => {
    const hidden = new Set(this.hiddenTypes());
    return CREATEABLE_RELATION_TYPES.map(type => ({
      type,
      label: this.i18n.t(CATALOG_RELATION_LABEL_KEY[type]),
      hidden: hidden.has(type),
    }));
  });
  /** `REQUIRES` hidden changes only the drawing: the unlock keeps working. */
  readonly requiresHidden = computed(() => this.hiddenTypes().includes('REQUIRES'));

  /** Replaces the whole hidden list, then re-reads it so two fast clicks cannot overwrite each other. */
  toggleHiddenType(type: CatalogRelationType, hide: boolean): void {
    const hidden = new Set(this.hiddenTypes());
    if (hide) hidden.add(type);
    else hidden.delete(type);
    this.store.setHiddenRelationTypes([...hidden], () => this.hiddenTypesTick.update(n => n + 1));
  }

  readonly manualLayoutKey = computed(() => {
    const user = this.tokenStore.userId();
    const organization = this.tokenStore.organizationId();
    const course = this.courseCohortId();
    const roadmap = this.activeRoadmapId() || this.store.roadmapId();
    return user && organization && course && roadmap
      ? `roadmap.visual-layout.${encodeURIComponent(JSON.stringify([organization, user, course, roadmap]))}`
      : '';
  });

  /** «Nueva sección» (structure pane, empty map): the chooser's section path, without the chooser. */
  openNewSection(): void {
    if (!this.canCreateSections() || this.creationSaving() || this.sectionActionBusy()) return;
    if (this.isOwnRoadmap()) {
      this.openCreation({});
      this.creationKind.set('section');
      return;
    }
    this.managedError.set('');
    this.managedCreating.set(true);
  }

  /**
   * Creates a Courses-managed section like the General view does, then syncs the roadmap so the
   * frame appears, and selects it.
   */
  createManagedSection(value: SectionFormValue): void {
    if (this.sectionActionBusy()) return;
    this.sectionActionBusy.set(true);
    this.managedError.set('');
    this.coursesSections
      .createSection(this.courseCohortId(), {
        title: value.title,
        description: value.description,
        isVisible: value.isVisible,
      })
      .subscribe({
        next: created => {
          this.store.syncSections({
            quiet: true,
            includeSecondary: true,
            onOk: () => {
              this.managedCreating.set(false);
              this.sectionActionBusy.set(false);
              const section = this.store
                .sections()
                .find(item => item.courseSectionId === created.id);
              if (!section) {
                // Created in Courses, but the roadmap sync has not brought it in yet.
                const message = this.i18n.t('graphEditor.sectionActions.createdPending');
                this.liveStatus.set(message);
                this.toast.show('info', message);
                return;
              }
              this.selectedRelationKey.set(null);
              this.selectedId.set(null);
              this.selectedUnitId.set(section.id);
              this.openContextualPanel();
              this.announce('graphEditor.sectionActions.created', { name: section.name });
              afterNextRender(
                () => this.graphCanvas()?.focusElement({ id: section.id, kind: 'section' }),
                { injector: this.injector },
              );
            },
            onError: () => {
              this.managedCreating.set(false);
              this.sectionActionFailed();
            },
          });
        },
        error: () => {
          this.sectionActionBusy.set(false);
          this.managedError.set(this.i18n.t('graphEditor.sectionActions.failed'));
        },
      });
  }

  private managedSectionAction(section: Section, action: string): void {
    if (!section.courseSectionId) return;
    this.sectionActionBusy.set(true);
    this.managedError.set('');
    this.coursesSections.getAllActiveSections(this.courseCohortId()).subscribe({
      next: sections => {
        const target = sections.find(item => item.id === section.courseSectionId);
        if (!target) {
          this.sectionActionFailed();
          return;
        }
        if (action === 'rename' || action === 'delete' || action === 'add') {
          this.sectionActionBusy.set(false);
          if (action === 'rename') this.managedEditing.set(target);
          else if (action === 'delete') this.managedDeleting.set(target);
          else this.managedParent.set(target);
          return;
        }
        if (action === 'show' || action === 'hide') {
          this.coursesSections
            .updateSection(target.id, {
              title: target.title,
              description: target.description,
              isVisible: action === 'show',
            })
            .subscribe({
              next: () => this.managedActionComplete(section.id),
              error: () => this.sectionActionFailed(),
            });
          return;
        }
        if (action === 'up' || action === 'down') {
          const siblings = sections
            .filter(item => (item.parentSectionId ?? null) === (target.parentSectionId ?? null))
            .sort((a, b) => a.orderIndex - b.orderIndex);
          const index = siblings.findIndex(item => item.id === target.id);
          const other = index + (action === 'up' ? -1 : 1);
          if (index < 0 || other < 0 || other >= siblings.length) {
            this.sectionActionFailed();
            return;
          }
          [siblings[index], siblings[other]] = [siblings[other], siblings[index]];
          const ordered: string[] = [];
          const visited = new Set<string>();
          const visit = (item: SectionResponse): void => {
            if (visited.has(item.id)) return;
            visited.add(item.id);
            ordered.push(item.id);
            const children =
              item.id === target.parentSectionId
                ? siblings
                : sections
                    .filter(child => child.parentSectionId === item.id)
                    .sort((a, b) => a.orderIndex - b.orderIndex);
            children.forEach(visit);
          };
          const roots = target.parentSectionId
            ? sections
                .filter(item => !item.parentSectionId)
                .sort((a, b) => a.orderIndex - b.orderIndex)
            : siblings;
          roots.forEach(visit);
          sections.forEach(visit);
          this.coursesSections.reorderSections(this.courseCohortId(), ordered).subscribe({
            next: () => this.managedActionComplete(section.id),
            error: () => this.sectionActionFailed(),
          });
        }
      },
      error: () => this.sectionActionFailed(),
    });
  }

  saveManagedSection(value: SectionFormValue): void {
    const target = this.managedEditing();
    const parent = this.managedParent();
    const id = this.selectedUnitId();
    if ((!target && !parent) || !id || this.sectionActionBusy()) return;
    this.sectionActionBusy.set(true);
    this.managedError.set('');
    const request = target
      ? this.coursesSections.updateSection(target.id, {
          title: value.title,
          description: value.description,
          isVisible: value.isVisible,
        })
      : this.coursesSections.createSection(this.courseCohortId(), {
          title: value.title,
          description: value.description,
          isVisible: value.isVisible,
          parentSectionId: parent?.id,
        });
    request.subscribe({
      next: () => {
        this.managedEditing.set(null);
        this.managedParent.set(null);
        this.managedActionComplete(id);
      },
      error: () => {
        this.sectionActionBusy.set(false);
        this.managedError.set(this.i18n.t('graphEditor.sectionActions.failed'));
      },
    });
  }

  deleteManagedSection(): void {
    const target = this.managedDeleting();
    const id = this.selectedUnitId();
    if (!target || !id || this.sectionActionBusy()) return;
    this.sectionActionBusy.set(true);
    this.managedError.set('');
    this.coursesSections.deleteSection(target.id).subscribe({
      next: () => {
        this.managedDeleting.set(null);
        this.selectedUnitId.set(null);
        this.managedActionComplete(id);
      },
      error: () => {
        this.sectionActionBusy.set(false);
        this.managedError.set(this.i18n.t('graphEditor.sectionActions.failed'));
      },
    });
  }

  private managedActionComplete(id: string): void {
    this.store.syncSections({
      quiet: true,
      includeSecondary: true,
      onOk: () => this.sectionActionComplete(id),
      onError: () => this.sectionActionFailed(),
    });
  }

  saveSectionName(): void {
    const section = this.store.sectionById(this.renamingSectionId() ?? '');
    const name = this.sectionNameDraft().trim();
    if (!section || name.length < 3 || name.length > 80 || this.sectionActionBusy()) return;
    this.sectionActionBusy.set(true);
    this.store.editSection(
      section.id,
      { name, xpThreshold: section.xpThreshold, biome: section.biome },
      () => {
        this.sectionActionComplete(section.id, 'rename');
      },
      () => this.sectionActionFailed(),
    );
  }

  deleteSection(): void {
    const id = this.deletingSectionId();
    if (!id || this.sectionActionBusy()) return;
    this.sectionActionBusy.set(true);
    this.store.removeSection(
      id,
      () => {
        this.deletingSectionId.set(null);
        this.selectedUnitId.set(null);
        this.sectionActionComplete(id);
      },
      () => this.sectionActionFailed(),
    );
  }

  private sectionActionComplete(id: string, dialog?: 'biome' | 'rename'): void {
    this.store.reloadConfirmed(
      () => {
        this.sectionActionBusy.set(false);
        this.announce('graphEditor.sectionActions.saved');
        if (dialog) {
          this.closeEditDialog(dialog);
          return;
        }
        this.focusAfterRender(
          `[data-section="${CSS.escape(id)}"], [data-tree-id="${CSS.escape(id)}"], .tree-toggle`,
        );
      },
      () => this.sectionActionFailed(),
    );
  }

  private sectionActionFailed(): void {
    this.sectionActionBusy.set(false);
    this.liveAlert.set(this.i18n.t('graphEditor.sectionActions.failed'));
  }

  readonly zoneFormOpen = signal(false);
  readonly zoneSaving = signal(false);
  readonly zoneName = signal('');
  readonly selectedSectionManaged = computed(() =>
    isSectionManagedInCourses(this.store.sectionById(this.selectedUnitId() ?? '')),
  );
  readonly selectedSectionDepth = computed(() => {
    const find = (sections: readonly Section[], depth: number): number => {
      for (const section of sections) {
        if (section.id === this.selectedUnitId()) return depth;
        const nested = find(section.subsections ?? [], depth + 1);
        if (nested) return nested;
      }
      return 0;
    };
    return find(this.store.sections(), 1);
  });

  createZone(): void {
    const id = this.selectedUnitId();
    const name = this.zoneName().trim();
    if (
      !id ||
      this.zoneSaving() ||
      this.creationSaving() ||
      this.pendingCreated() ||
      this.selectedSectionManaged() ||
      this.selectedSectionDepth() < 1 ||
      this.selectedSectionDepth() >= 5 ||
      name.length < 3 ||
      name.length > 80
    )
      return;
    const origin = this.creationSnapshot();
    this.zoneSaving.set(true);
    this.store.addZone(
      id,
      name,
      section => {
        this.zoneSaving.set(false);
        const returnFocus = this.dialogOrigin;
        this.closeEditDialog('zone');
        this.zoneName.set('');
        this.createdEntity(section.id, 'section', origin, returnFocus);
      },
      {
        onError: () => {
          this.zoneSaving.set(false);
          this.sectionActionFailed();
        },
      },
    );
  }

  publishContent(request: SectionContentPublishRequest): void {
    if (this.contentUploading()) return;
    this.contentUploading.set(true);
    this.contentUploadError.set(null);
    this.contents.publish(this.courseCohortId(), request.draft, request.courseSectionId).subscribe({
      next: content => {
        this.contentUploading.set(false);
        this.uploadedContent.set(content);
        this.store.loadMaterials();
      },
      error: () => {
        this.contentUploading.set(false);
        this.contentUploadError.set(this.i18n.t('graphEditor.wizard.uploadFailed'));
      },
    });
  }

  /**
   * An arrow clicked on the map opens the same relation inspector as the list. Unlike a row,
   * pressing the selected arrow again keeps it open; an unknown key is ignored.
   */
  onCanvasRelation(key: string): void {
    const relation = this.relations().find(candidate => candidate.key === key);
    if (!relation) return;
    this.selectedUnitId.set(null);
    if (!this.isSelectedRelation(relation)) this.selectRelation(relation);
    else this.openContextualPanel();
  }

  /** Opens the assistant without navigating away from the graph. */
  onAddNode(): void {
    this.openCreation({});
  }

  openCreation(context: LearningMapCreateRequest): void {
    if (this.createdRuleRetry() || this.pendingCreated()) return;
    this.creationTrigger =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.creationContext.set(context);
    this.creationKind.set(this.wizardDraft()?.nodeType ?? '');
    if (context.sectionId) {
      const section = this.nameOf(context.sectionId, 'section');
      if (context.prerequisiteId)
        this.announce('graphEditor.wizard.contextPrerequisite', {
          section,
          prerequisite: this.nameOf(context.prerequisiteId, context.prerequisiteKind ?? 'node'),
        });
      else this.announce('graphEditor.wizard.contextSection', { section });
    } else if (context.prerequisiteId) {
      this.announce('graphEditor.wizard.contextFreePrerequisite', {
        prerequisite: this.nameOf(context.prerequisiteId, context.prerequisiteKind ?? 'node'),
      });
    } else this.announce('graphEditor.connect.createRequested');
    this.uploadedContent.set(null);
    this.contentUploadError.set(null);
    this.store.loadMaterials();
  }

  /** The chooser's pick: the shared editor drawer (or the section form) opens for it. */
  onCreateChosen(choice: CreateChoice): void {
    const context = this.creationContext();
    if (!context) return;
    if (choice.kind === 'section' && !this.isOwnRoadmap()) {
      this.closeCreation();
      this.openNewSection();
      return;
    }
    this.creationContext.set(
      choice.sectionId ? { ...context, sectionId: choice.sectionId } : context,
    );
    this.creationKind.set(choice.kind);
  }

  closeCreation(): void {
    const context = this.creationContext();
    this.creationContext.set(null);
    this.creationKind.set('');
    this.contextualPanelOpen.set(false);
    this.wizardDraft.set(null);
    if (
      !this.challengeAuthoring() &&
      context?.sectionId &&
      this.nodeDraftStorage.peek(context.sectionId)?.wizard
    ) {
      this.nodeDraftStorage.clear();
    }
    const trigger = this.creationTrigger;
    afterNextRender(() => trigger?.focus(), { injector: this.injector });
  }

  onWizardCreateChallenge(wizard: NodeWizardDraft): void {
    if (!this.canAuthorChallenges() || this.challengeAuthoring() || this.creationSaving()) return;
    const unitId = wizard.sectionId;
    const draft = {
      unitId,
      courseSectionId: '',
      intent: 'challenge' as const,
      knownIds: [],
      savedAt: Date.now(),
      wizard,
      form: {
        heading: 'roadmapNodes.newChallengeHeading',
        title: wizard.name,
        description: wizard.description,
        url: '',
        isMandatory: wizard.isMandatory,
        nodeType: wizard.nodeType,
        challengeId: wizard.challengeId,
        difficulty: wizard.difficulty,
        livesPolicy: wizard.livesPolicy,
        usesAi: wizard.usesAi,
        available: wizard.available,
      },
    };
    if (!this.nodeDraftStorage.save(draft)) {
      this.liveAlert.set(this.i18n.t('roadmapNodes.challengeDraftNotSaved'));
      return;
    }
    this.challengeAuthoring.set(true);
    const failed = (): void => {
      this.nodeDraftStorage.clear();
      this.liveAlert.set(this.i18n.t('roadmapNodes.challengeAuthoringFailed'));
    };
    void this.router
      .navigate(['/challenges', 'new'], {
        queryParams: {
          description: wizard.description || null,
          difficulty: wizard.difficulty,
          usesAi: String(wizard.usesAi),
          origin: 'course',
          courseCohortId: this.store.courseCohortId(),
          nodeUnitId: unitId,
          returnUrl: this.router.url,
        },
      })
      .then(ok => {
        if (!ok) failed();
      })
      .catch(failed)
      .finally(() => this.challengeAuthoring.set(false));
  }

  private resumeWizard(): void {
    const state = this.location.getState() as Record<string, unknown> | null;
    const created = state?.[CREATED_CHALLENGE_STATE_KEY] as CreatedChallengeForNode | undefined;
    if (this.creationContext()) return;
    const findDraft = (sections: readonly Section[]): NodeWizardDraft | null => {
      for (const section of sections) {
        const draft = this.nodeDraftStorage.peek(section.id)?.wizard;
        if (draft) return draft;
        const nested = findDraft(section.subsections ?? []);
        if (nested) return nested;
      }
      return null;
    };
    const wizard = created
      ? this.nodeDraftStorage.peek(created.nodeUnitId)?.wizard
      : findDraft(this.store.sections());
    if (!wizard) return;
    this.wizardDraft.set(wizard);
    this.openCreation({
      sectionId: wizard.sectionId,
      ...(wizard.prerequisiteId
        ? {
            prerequisiteId: wizard.prerequisiteId,
            prerequisiteKind: wizard.prerequisiteKind ?? 'node',
          }
        : {}),
    });
    if (!created) return;
    const { [CREATED_CHALLENGE_STATE_KEY]: _consumed, ...rest } = state ?? {};
    this.location.replaceState(this.location.path(true), '', rest);
    this.challenges.getOwnChallenges({ size: 100 }).subscribe({
      next: page => {
        const challenge = page.content.find(
          item => item.id === created.challengeId && item.status !== 'ARCHIVED',
        );
        const draft = this.wizardDraft();
        if (!challenge || !draft) {
          this.liveAlert.set(this.i18n.t('roadmapNodes.createdChallengeMissing'));
          return;
        }
        this.wizardDraft.set({
          ...draft,
          challengeId: challenge.id,
          challengeTitle: challenge.title ?? '',
          nodeType:
            challenge.type === 'PRACTICAL' ? 'practical-challenge' : 'theoretical-challenge',
          difficulty: challenge.difficulty ?? draft.difficulty,
          available: challenge.status === 'PUBLISHED' ? draft.available : false,
        });
        this.challengePoolStore.reload();
      },
      error: () => this.liveAlert.set(this.i18n.t('roadmapNodes.createdChallengeMissing')),
    });
  }

  private creationSnapshot(): {
    context: LearningMapCreateRequest | null;
    nodeId: string | null;
    sectionId: string | null;
    relation: string | null;
    course: string | null;
    roadmap: string | null;
  } {
    return {
      context: this.creationContext(),
      nodeId: this.selectedId(),
      sectionId: this.selectedUnitId(),
      relation: this.selectedRelationKey(),
      course: this.store.courseCohortId(),
      roadmap: this.store.roadmapId(),
    };
  }

  private createdEntity(
    id: string,
    kind: 'node' | 'section',
    origin: ReturnType<GraphEditorPageComponent['creationSnapshot']>,
    returnFocus?: HTMLElement | null,
  ): void {
    this.pendingCreated.set({ id, kind, origin, returnFocus });
    this.reconcileCreatedEntity();
  }

  private reconcileCreatedEntity(): void {
    const pending = this.pendingCreated();
    if (!pending) return;
    this.creationSaving.set(true);
    if (
      this.store.courseCohortId() !== pending.origin.course ||
      this.store.roadmapId() !== pending.origin.roadmap
    ) {
      this.creationSaving.set(false);
      this.pendingCreated.set(null);
      return;
    }
    this.store.reloadConfirmed(
      () => {
        this.creationSaving.set(false);
        const exists =
          pending.kind === 'section'
            ? !!this.store.sectionById(pending.id)
            : this.allSections().some(section =>
                section.activities.some(node => node.id === pending.id),
              );
        if (!exists) {
          this.createdReadFailed();
          return;
        }
        this.pendingCreated.set(null);
        this.creationRuleError.set(false);
        const origin = pending.origin;
        if (
          this.creationContext() !== origin.context ||
          this.selectedId() !== origin.nodeId ||
          this.selectedUnitId() !== origin.sectionId ||
          this.selectedRelationKey() !== origin.relation
        )
          return;
        if (origin.context) this.closeCreation();
        this.selectedRelationKey.set(null);
        this.selectedUnitId.set(pending.kind === 'section' ? pending.id : null);
        this.selectedId.set(pending.kind === 'node' ? pending.id : null);
        this.openContextualPanel();
        this.announce('graphEditor.save.saved');
        if (pending.returnFocus?.isConnected) {
          afterNextRender(() => pending.returnFocus?.focus(), { injector: this.injector });
          return;
        }
        afterNextRender(
          () => {
            const stillSelected =
              pending.kind === 'node'
                ? this.selectedId() === pending.id
                : this.selectedUnitId() === pending.id;
            if (
              stillSelected &&
              this.store.roadmapId() === origin.roadmap &&
              this.store.courseCohortId() === origin.course
            )
              this.graphCanvas()?.focusElement({ id: pending.id, kind: pending.kind });
          },
          { injector: this.injector },
        );
      },
      () => this.createdReadFailed(),
    );
  }

  private createdReadFailed(): void {
    this.creationSaving.set(false);
    this.creationRuleError.set(true);
    this.creationPartialMessage.set(this.i18n.t('graphEditor.save.refreshFailed'));
    this.liveAlert.set(this.creationPartialMessage());
  }

  saveCreatedSubsection(result: { parentId: string; name: string }): void {
    if (this.creationSaving() || this.pendingCreated()) return;
    const origin = this.creationSnapshot();
    this.creationSaving.set(true);
    this.store.addZone(
      result.parentId,
      result.name,
      section => this.createdEntity(section.id, 'section', origin),
      { onError: () => this.creationSaving.set(false) },
    );
  }

  saveCreatedSection(result: SectionWizardResult): void {
    if (!this.isOwnRoadmap() || this.creationSaving() || this.pendingCreated()) return;
    const origin = this.creationSnapshot();
    this.creationSaving.set(true);
    this.store.addSection(
      result.section,
      result.position,
      section => {
        this.pendingCreated.set({ id: section.id, kind: 'section', origin });
        if (!result.ruleIds.length) {
          this.reconcileCreatedEntity();
          return;
        }
        this.createdRuleRetry.set({
          id: section.id,
          kind: 'section',
          rule: { op: result.ruleMode, operands: result.ruleIds.map(elementId => ({ elementId })) },
        });
        this.retryCreatedRule();
      },
      () => this.creationSaving.set(false),
    );
  }

  saveCreatedNode(result: NodeWizardResult): void {
    if (this.creationSaving() || this.savingOwner() || this.pendingCreated()) return;
    const origin = this.creationSnapshot();
    const activities = (this.store.sectionById(result.sectionId)?.activities ?? []).filter(
      isEditableActivity,
    );
    const position = result.position;
    const after = activities.findIndex(item => item.id === position);
    const sortOrder =
      position === '__start'
        ? activities.length
          ? sortOrderOf(activities[0], 0)
          : 1
        : position === '__end' || after < 0
          ? activities.length
            ? sortOrderOf(activities[activities.length - 1], activities.length - 1) + 1
            : 1
          : sortOrderOf(activities[after], after) + 1;
    this.creationSaving.set(true);
    this.store.addActivity(result.sectionId, result.node, () => undefined, {
      rule:
        result.rule && (result.rule.operands.length > 0 || result.rule.minXp)
          ? result.rule
          : undefined,
      sortOrder,
      onCreatedDetails: node => this.createdEntity(node.id, 'node', origin),
      onPartialCreated: node => {
        this.liveAlert.set(this.i18n.t('roadmapStore.linkFailedOnCreate'));
        this.createdEntity(node.id, 'node', origin);
      },
      onError: () => this.creationSaving.set(false),
    });
  }

  retryCreatedRule(): void {
    const retry = this.createdRuleRetry();
    if (!retry) {
      this.reconcileCreatedEntity();
      return;
    }
    if (this.savingOwner()) return;
    this.creationSaving.set(true);
    if (this.createdRuleRefreshPending()) {
      this.createdRuleRetry.set(null);
      this.createdRuleRefreshPending.set(false);
      this.reconcileCreatedEntity();
      return;
    }
    this.session.saveConnectionRule(
      retry.id,
      retry.kind,
      retry.rule,
      () => {
        this.createdRuleRetry.set(null);
        this.reconcileCreatedEntity();
      },
      error => {
        this.creationSaving.set(false);
        this.creationRuleError.set(true);
        const refreshFailed = error === 'refresh-failed';
        this.createdRuleRefreshPending.set(refreshFailed);
        const reason = this.i18n.t(
          refreshFailed ? 'graphEditor.save.refreshFailed' : 'graphEditor.save.failed',
        );
        this.creationPartialMessage.set(
          refreshFailed
            ? reason
            : this.i18n.t(
                retry.kind === 'section'
                  ? 'graphEditor.save.sectionPartial'
                  : 'graphEditor.save.nodePartial',
                { reason },
              ),
        );
        this.liveAlert.set(this.creationPartialMessage());
      },
    );
  }

  /**
   * Every shown relation with its sentence: the accessible, typed alternative to the arrows.
   * `ownerRelationRows` keeps the active node's ones for «Conexiones».
   */
  readonly relationRows = computed(() =>
    this.shownRelations().map(relation => ({
      relation,
      text: this.relationText(relation),
    })),
  );

  /** «Entrega final requiere Introducción»; symmetric relations never read as a direction. */
  private relationText(relation: EditorRelation): string {
    const source = this.nameOf(relation.sourceId, relation.sourceKind);
    const target = this.nameOf(relation.targetId, relation.targetKind);
    // A blank own label falls back to the type's name, like an absent one.
    const label = relation.label?.trim()
      ? relation.label
      : this.i18n.t(CATALOG_RELATION_LABEL_KEY[relation.type]);
    const base =
      relation.kind === 'requires'
        ? this.i18n.t('graphEditor.relations.requires', { target, source })
        : relation.type === 'RELATED_TO'
          ? this.i18n.t('graphEditor.relations.symmetric', { source, target, label })
          : this.i18n.t('graphEditor.relations.directed', { source, target, label });
    return relation.visible ? base : this.i18n.t('graphEditor.relations.hidden', { text: base });
  }

  /**
   * Display name of a node: an editable node first, then any activity, then the raw id, so a
   * stale reference still reads as something.
   */
  private nameOf(id: string, kind: 'node' | 'section' = 'node'): string {
    if (kind === 'section') {
      const find = (sections: readonly Section[]): string | undefined => {
        for (const section of sections) {
          if (section.id === id) return section.name;
          const nested = find(section.subsections ?? []);
          if (nested) return nested;
        }
        return undefined;
      };
      return find(this.store.sections()) ?? id;
    }
    return this.nodesById().get(id)?.name ?? this.activities().get(id)?.name ?? id;
  }

  // ---------------------------------------------------------------------------------------------
  // Active owner and per-owner drafts.
  // ---------------------------------------------------------------------------------------------

  /** Node an entry point asked for, e.g. the course map's «Editar en el mapa de aprendizaje». */
  private readonly requestedNode = toSignal(
    this.route.queryParamMap.pipe(map(params => params.get('select') ?? params.get('node'))),
    {
      initialValue:
        this.route.snapshot.queryParamMap.get('select') ??
        this.route.snapshot.queryParamMap.get('node'),
    },
  );

  /**
   * Graph selection, which is also the panel's owner. Starts on the node asked for by `?node=`,
   * else the first node with a saved rule, else the first node. A reload keeps it while the node
   * still exists. Every per-node signal below (`linkedSignal` on it) resets when it changes.
   */
  readonly selectedId = linkedSignal<EditorNode[], string | null>({
    source: this.nodes,
    computation: (nodes, previous) => {
      if (previous && (previous.value || previous.source.length > 0))
        return previous.value && nodes.some(node => node.id === previous.value)
          ? previous.value
          : null;
      const requested = this.requestedNode();
      return requested && nodes.some(node => node.id === requested) ? requested : null;
    },
  });

  readonly collapsedTreeIds = signal<readonly string[]>([]);
  readonly allSections = computed(() => withSubsections(this.store.sections()));
  readonly overviewCounts = computed<GraphOverviewCounts>(() => ({
    nodes: this.nodes().length,
    relations: this.relations().length,
    sections: this.allSections().length,
  }));
  readonly overviewKicker = computed(
    () => `${this.activeRoadmapName()} · ${this.commissionLabel()}`,
  );
  readonly overviewReview = computed<GraphOverviewReviewItem[]>(() => {
    const empty = this.allSections()
      .filter(
        section => !section.activities.some(isEditableActivity) && !section.subsections?.length,
      )
      .map(section => ({
        id: section.id,
        name: section.name,
        kind: 'section' as const,
        reason: 'empty' as const,
      }));
    return empty.slice(0, 4);
  });

  /** «⋯» menu: what the old toolbar offered besides the map itself. */
  readonly viewMenuItems = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    const mark = (active: boolean, label: string): string => (active ? `✓ ${label}` : label);
    return [
      {
        id: 'batch',
        label: this.i18n.t(
          this.batchActive() ? 'graphEditor.batch.close' : 'graphEditor.batch.start',
        ),
        disabled: !!this.savingOwner(),
      },
      ...(['all', 'requires', 'info'] as const).map(value => ({
        id: `filter:${value}`,
        label: mark(
          this.relationFilter() === value,
          `${this.i18n.t('graphEditor.filter.label')}: ${this.i18n.t(`graphEditor.filter.${value}`)}`,
        ),
      })),
      {
        id: 'hidden',
        label: this.i18n.t(
          this.showHidden() ? 'graphEditor.topbar.hiddenOn' : 'graphEditor.topbar.hiddenOff',
        ),
      },
    ];
  });

  onViewMenu(id: string): void {
    if (id === 'batch') {
      if (this.batchActive()) this.cancelBatch();
      else this.startBatch();
    } else if (id === 'hidden') this.showHidden.update(value => !value);
    else if (id.startsWith('filter:')) this.setFilter(id.slice('filter:'.length));
  }

  readonly searchQuery = signal('');
  readonly searchResults = computed<GraphTreeSelection[]>(() => {
    const query = searchable(this.searchQuery());
    if (!query) return [];
    return [
      ...this.allSections()
        .filter(section => searchable(section.name).includes(query))
        .map(section => ({ id: section.id, kind: 'section' as const })),
      ...this.nodes()
        .filter(node => searchable(node.name).includes(query))
        .map(node => ({ id: node.id, kind: 'node' as const })),
    ];
  });
  readonly searchIndex = signal(-1);

  setSearchQuery(value: string): void {
    this.searchQuery.set(value);
    this.searchIndex.set(-1);
  }

  searchNext(event: KeyboardEvent): void {
    if (
      event.key !== 'Enter' ||
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    )
      return;
    event.preventDefault();
    const results = this.searchResults();
    if (!results.length) {
      this.announce('graphEditor.search.noResults');
      return;
    }
    const index = (this.searchIndex() + 1) % results.length;
    this.searchIndex.set(index);
    this.selectTreeItem(results[index]);
    this.announce('graphEditor.search.position', { current: index + 1, total: results.length });
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('.toolbar-search input')?.focus(),
      {
        injector: this.injector,
      },
    );
  }

  toggleTree(id: string): void {
    this.collapsedTreeIds.update(ids =>
      ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id],
    );
  }

  collapseAllTree(): void {
    this.collapsedTreeIds.set(this.allSections().map(section => section.id));
  }

  selectTreeItem(item: GraphTreeSelection): void {
    if (this.batchActive()) {
      this.batchCanvasPick(item);
      return;
    }
    if (this.pickOwner()) {
      this.pickCandidate(item);
      return;
    }
    this.mode.set('select');
    this.creationContext.set(null);
    this.openContextualPanel();
    if (item.kind === 'section') {
      this.selectedId.set(null);
      this.closeEdgeEditor(false);
      this.selectedUnitId.set(item.id);
      this.openContextualPanel();
    } else this.onSelectNode({ id: item.id });
    if (!this.isMobile())
      afterNextRender(() => this.graphCanvas()?.focusElement(item), { injector: this.injector });
  }

  /** The node of the node view; `null` shows the empty inspector. */
  readonly owner = computed<EditorNode | null>(() => {
    const id = this.selectedId();
    return id ? (this.nodesById().get(id) ?? null) : null;
  });

  readonly moveSectionTarget = linkedSignal(() => this.owner()?.unitId ?? '');
  readonly moveSectionBusy = signal(false);
  readonly moveSectionError = signal('');
  readonly moveSectionOptions = computed<GenericSelectOption[]>(() => {
    const result: GenericSelectOption[] = [];
    const visit = (sections: readonly Section[], depth: number): void => {
      for (const section of sections) {
        result.push({ value: section.id, label: `${'— '.repeat(depth)}${section.name}` });
        visit(section.subsections ?? [], depth + 1);
      }
    };
    visit(this.store.sections(), 0);
    return result;
  });
  readonly validateNodeMove = (
    nodeId: string,
    target: string,
  ): { allowed: boolean; reason: string; dependency?: boolean } => {
    const node = this.nodesById().get(nodeId);
    if (!node || !target || node.unitId === target)
      return { allowed: false, reason: this.i18n.t('graphEditor.data.moveSection.choose') };
    const violations = nodeMoveViolations(
      this.store.sections(),
      this.store.connections(),
      nodeId,
      target,
    );
    if (violations === null)
      return { allowed: false, reason: this.i18n.t('graphEditor.save.invalid') };
    if (violations.length)
      return {
        allowed: false,
        dependency: true,
        reason: this.i18n.t('graphEditor.data.moveSection.blockedByDependency'),
      };
    return { allowed: true, reason: '' };
  };
  readonly moveSectionPreflight = computed(
    () => this.validateNodeMove(this.owner()?.id ?? '', this.moveSectionTarget()).reason,
  );

  readonly moveSectionReason = computed(
    () => this.moveSectionError() || this.moveSectionPreflight(),
  );

  setMoveSection(value: string): void {
    this.moveSectionError.set('');
    this.moveSectionTarget.set(value);
  }

  moveSelectedToSection(): void {
    const owner = this.owner();
    if (!owner) return;
    this.moveNodeToSection(owner.id, this.moveSectionTarget(), true);
  }

  moveNodeToSection(nodeId: string, target: string, fromSelector = false): void {
    const validation = this.validateNodeMove(nodeId, target);
    if (this.moveSectionBusy()) return;
    if (!validation.allowed) {
      this.liveAlert.set(validation.reason);
      if (validation.dependency && !fromSelector) this.toast.show('error', validation.reason);
      return;
    }
    this.moveSectionError.set('');
    this.moveSectionBusy.set(true);
    this.announce('graphEditor.data.moveSection.saving');
    this.store.moveActivityToSection(
      nodeId,
      target,
      () => {
        this.store.reloadConfirmed(
          () => {
            this.moveSectionBusy.set(false);
            this.announce('graphEditor.data.moveSection.saved');
            if (fromSelector && this.moveDialogOpen()) {
              this.closeEditDialog('move');
              return;
            }
            afterNextRender(() => this.graphCanvas()?.focusElement({ id: nodeId, kind: 'node' }), {
              injector: this.injector,
            });
          },
          () => {
            this.moveSectionBusy.set(false);
            this.moveSectionError.set(this.i18n.t('graphEditor.save.refreshFailed'));
            this.liveAlert.set(this.moveSectionError());
          },
        );
      },
      error => {
        this.moveSectionBusy.set(false);
        this.moveSectionError.set(
          roadmapErrorMessage(error, this.i18n.t('graphEditor.data.moveSection.failed'), this.i18n),
        );
        this.liveAlert.set(this.moveSectionError());
        if (fromSelector)
          this.focusAfterRender(
            this.moveDialogOpen()
              ? '#move-dialog-select select'
              : 'app-node-inspector .move-section select',
          );
        else
          afterNextRender(() => this.graphCanvas()?.focusElement({ id: nodeId, kind: 'node' }), {
            injector: this.injector,
          });
      },
    );
  }

  readonly selectedActivityIndex = computed(() => {
    const node = this.owner();
    if (!node) return -1;
    const section = this.allSections().find(item => item.id === node.unitId);
    return (
      section?.activities.filter(isEditableActivity).findIndex(item => item.id === node.id) ?? -1
    );
  });
  readonly canMoveSelectedUp = computed(() => this.selectedActivityIndex() > 0);
  readonly canMoveSelectedDown = computed(() => {
    const node = this.owner();
    if (!node) return false;
    const section = this.allSections().find(item => item.id === node.unitId);
    const index = this.selectedActivityIndex();
    return index >= 0 && index < (section?.activities.filter(isEditableActivity).length ?? 0) - 1;
  });

  moveSelectedActivity(offset: number): void {
    const node = this.owner();
    if (!node || (offset < 0 ? !this.canMoveSelectedUp() : !this.canMoveSelectedDown())) return;
    this.reorderNode({ nodeId: node.id, targetIndex: this.selectedActivityIndex() + offset });
  }

  connectSelectedActivity(): void {
    const node = this.owner();
    if (!node) return;
    this.setMode('connect');
    this.graphCanvas()?.beginConnection({ id: node.id, kind: 'node' });
    if (this.isMobile()) this.mobilePanel.set(null);
  }

  reorderNode(request: { nodeId: string; targetIndex: number }): void {
    if (this.moveSectionBusy()) return;
    const node = this.nodesById().get(request.nodeId);
    if (!node) return;
    const section = withSubsections(this.store.sections()).find(item => item.id === node.unitId);
    const editable = section?.activities.filter(isEditableActivity) ?? [];
    const remaining = editable.filter(item => item.id !== node.id);
    if (!remaining.length) return;
    const index = Math.max(0, Math.min(request.targetIndex, remaining.length));
    if (editable.findIndex(item => item.id === node.id) === index) return;
    const neighbor = remaining[Math.min(index, remaining.length - 1)];
    if (!neighbor) return;
    this.moveSectionBusy.set(true);
    this.announce('graphEditor.data.moveSection.saving');
    const focus = (): void => {
      afterNextRender(() => this.graphCanvas()?.focusElement({ id: node.id, kind: 'node' }), {
        injector: this.injector,
      });
    };
    this.store.moveActivityTo(
      node.unitId,
      node.id,
      neighbor.id,
      index < remaining.length,
      () => {
        this.store.reloadConfirmed(
          () => {
            this.moveSectionBusy.set(false);
            this.announce('graphEditor.data.moveSection.saved');
            focus();
          },
          () => {
            this.moveSectionBusy.set(false);
            this.liveAlert.set(this.i18n.t('graphEditor.save.refreshFailed'));
            focus();
          },
        );
      },
      () => {
        this.moveSectionBusy.set(false);
        this.liveAlert.set(this.i18n.t('graphEditor.data.moveSection.failed'));
        focus();
      },
    );
  }

  /** Saved activity of the active node: what «Guardar» on «Datos» edits. */
  private readonly ownerActivity = computed<Activity | null>(() => {
    const id = this.selectedId();
    return id ? (this.activities().get(id) ?? null) : null;
  });

  // ---------------------------------------------------------------------------------------------
  // «Datos» tab: name and mandatory, saved with the store's node edit (the entity editor's PUT).
  // ---------------------------------------------------------------------------------------------

  private readonly dataFields = this.session.dataFields(this.owner, this.selectedId);
  readonly dataName = this.dataFields.name;
  readonly dataMandatory = this.dataFields.mandatory;
  readonly dataTouched = this.dataFields.touched;
  readonly dataSaving = this.session.dataSaving;
  readonly dataError = this.dataFields.error;

  /** `maxlength` of the name input and of a relation's own label. */
  readonly nameMax = NAME_MAX;

  /** Only a reading or a challenge has a mandatory choice; other types keep what is saved. */
  readonly mandatoryEditable = computed(() => {
    const type = this.owner()?.type;
    return !!type && hasMandatoryChoice(type);
  });

  /** Why the typed name cannot be saved (too short or too long once trimmed); empty when it can. */
  private readonly nameProblem = computed(() => {
    const length = this.dataName().trim().length;
    if (length < NAME_MIN) return this.i18n.t('graphEditor.data.nameTooShort', { n: NAME_MIN });
    if (length > NAME_MAX) return this.i18n.t('graphEditor.data.nameTooLong', { n: NAME_MAX });
    return '';
  });

  /** The name input's error: `nameProblem`, only once `dataTouched`. */
  readonly nameError = computed(() => (this.dataTouched() ? this.nameProblem() : ''));

  /**
   * Whether «Datos» differs from what is saved (the name compared trimmed): the tab's dot and the
   * footer on that tab. Leaving the page does not guard it; only rule drafts are guarded.
   */
  readonly dataDirty = computed(() => {
    const owner = this.owner();
    if (!owner) return false;
    return this.dataName().trim() !== owner.name || this.dataMandatory() !== owner.mandatory;
  });

  /**
   * «Guardar» on «Datos», through the store's node edit. Changing mandatory changes which nodes
   * can be prerequisites: the store reloads on success and every candidate and verdict of this
   * page is derived from it again. A failure keeps what the teacher typed and shows the error in
   * the tab, the footer and the alert region. Without a node, for an activity that is not
   * editable, or while a save is in flight, nothing happens; an invalid name is shown and
   * announced, and nothing is sent.
   */
  saveData(): void {
    const owner = this.owner();
    const activity = this.ownerActivity();
    if (!owner || !activity || !isEditableActivity(activity) || this.dataSaving()) return;
    this.dataTouched.set(true);
    const problem = this.nameProblem();
    if (problem) {
      this.liveAlert.set(problem);
      return;
    }
    const name = this.dataName().trim();
    // A type without a mandatory choice sends what is saved, whatever the checkbox shows.
    const isMandatory = this.mandatoryEditable() ? this.dataMandatory() : activity.isMandatory;
    this.dataError.set('');
    this.session.saveData(
      owner,
      activity,
      name,
      isMandatory,
      () => {
        this.announce('graphEditor.announce.dataSaved', { name });
      },
      () => {
        const message = this.i18n.t('graphEditor.data.saveFailed');
        this.dataError.set(message);
        this.liveAlert.set(message);
      },
    );
  }

  /**
   * The unit's own rule is edited in the requirements picker, which returns here. Query params of
   * «Configurar prerrequisitos» in the node view; `null` without a node hides the link.
   */
  readonly unitRulesQuery = computed(() => {
    const owner = this.owner();
    const course = this.courseCohortId();
    return owner
      ? {
          owner: 'section',
          id: owner.unitId,
          returnUrl: `/roadmap/teacher/course/${course}/graph`,
        }
      : null;
  });

  /** Route of the prerequisites screen: «Configurar prerrequisitos» in the node and unit views. */
  readonly unitRulesLink = computed(
    () => `/roadmap/teacher/course/${this.courseCohortId()}/requirements`,
  );

  /**
   * «Descartar» on «Datos»: puts back what is saved and clears the name and save errors. Never
   * calls the store.
   */
  discardData(): void {
    const owner = this.owner();
    if (!owner) return;
    this.dataName.set(owner.name);
    this.dataMandatory.set(owner.mandatory);
    this.dataTouched.set(false);
    this.dataError.set('');
    this.announce('graphEditor.announce.discarded');
  }

  /**
   * Open tab of the node view. It starts on «Desbloqueo» and is kept while moving between nodes;
   * a drafted REQUIRES and «Editar regla» switch to «Desbloqueo».
   */
  readonly tab = signal<NodeInspectorTab>('rule');

  /** A dot on a tab with unsaved changes, so they are not forgotten behind the other tab. */
  readonly tabs = computed<GenericTabItem[]>(() => [
    {
      id: 'data',
      label: `${this.i18n.t('graphEditor.panel.tabData')}${this.dataDirty() ? ' •' : ''}`,
    },
    {
      id: 'rule',
      label: `${this.i18n.t('graphEditor.panel.tabUnlock')}${this.dirty() ? ' •' : ''}`,
    },
  ]);

  // ---------------------------------------------------------------------------------------------
  // Fixed footer: one save and one discard for the open tab, always in view.
  // ---------------------------------------------------------------------------------------------

  /** Unsaved changes in the open tab: shows «Descartar» and enables «Guardar». */
  readonly footerDirty = computed(() => (this.tab() === 'data' ? this.dataDirty() : this.dirty()));

  /** The open tab cannot be saved as it is (rule tab only): disables «Guardar», the reason shows. */
  readonly footerBlocked = computed(() => this.tab() === 'rule' && !!this.ruleProblem());

  /** A save of the open tab in flight: disables both footer buttons. */
  readonly footerBusy = computed(() =>
    this.tab() === 'data' ? this.dataSaving() : this.saveState() === 'saving',
  );

  /**
   * Status at the left of the footer, by priority: saving, the open tab's failure, unsaved, saved.
   * A rule failure shows only while `saveState` is still `error`.
   */
  readonly footerStatus = computed<FooterStatus>(() => {
    const busy = this.footerBusy();
    // A failed save first; otherwise why the draft cannot be saved as it is.
    const ruleError = this.saveState() === 'error' ? this.saveError() : this.ruleProblem();
    const error = this.tab() === 'data' ? this.dataError() : ruleError;
    if (busy) return { tone: 'busy', text: this.i18n.t('graphEditor.footer.saving') };
    if (error) return { tone: 'error', text: error };
    return this.footerDirty()
      ? { tone: 'dirty', text: this.i18n.t('graphEditor.footer.unsaved') }
      : { tone: 'clean', text: this.i18n.t('graphEditor.footer.saved') };
  });

  /** Footer «Guardar»: saves the open tab only; the other tab keeps its changes. */
  saveCurrent(): void {
    if (this.tab() === 'data') this.saveData();
    else this.save();
  }

  /** Footer «Descartar»: discards the open tab only. */
  discardCurrent(): void {
    if (this.tab() === 'data') this.discardData();
    else this.discard();
  }

  /** The tab bar; any id other than `data` opens «Desbloqueo». */
  setTab(id: string): void {
    this.tab.set(id === 'data' ? 'data' : 'rule');
  }

  /**
   * Unsaved drafts by owner id: switching nodes keeps each one until saved or discarded. A draft
   * also goes when it matches the saved rule again (`commit`) or when the teacher leaves the page
   * discarding them; a failed save keeps it.
   */
  readonly drafts = this.session.drafts;
  private readonly saveStates = this.session.saveStates;
  /** Rule save of the open node: the footer status and the save buttons' busy state. */
  readonly saveState = computed<SaveState>(() => {
    const id = this.selectedId();
    return (id ? this.saveStates().get(id)?.state : undefined) ?? 'idle';
  });
  /** Failure of the open node's last rule save or of its validation; shown while in `error`. */
  readonly saveError = computed(() => {
    const id = this.selectedId();
    return (id ? this.saveStates().get(id)?.error : undefined) ?? '';
  });

  private readonly savingOwner = this.session.savingOwner;

  readonly creationContext = signal<LearningMapCreateRequest | null>(null);
  readonly creationSaving = signal(false);
  readonly creationRuleError = signal(false);
  readonly creationPartialMessage = signal('');
  private readonly createdRuleRefreshPending = signal(false);
  readonly createdRuleRetry = signal<{
    id: string;
    kind: 'node' | 'section';
    rule: RuleGroup;
  } | null>(null);
  readonly pendingCreated = signal<{
    id: string;
    kind: 'node' | 'section';
    origin: ReturnType<GraphEditorPageComponent['creationSnapshot']>;
    returnFocus?: HTMLElement | null;
  } | null>(null);
  private creationTrigger: HTMLElement | null = null;
  readonly collapsedFrames = signal<readonly string[]>([]);
  readonly connectionRetry = signal<LearningMapConnectionRequest | null>(null);
  readonly connectionError = signal('');
  private readonly refreshRetry = signal(false);
  readonly refreshingConnection = signal(false);

  private connectionRule(target: LearningMapEndpoint): RuleGroup | null {
    if (target.kind === 'node') {
      const activity = this.activities().get(target.id);
      return activity
        ? (activity.rule ?? savedNodeRuleOf(activity, this.store.connections()))
        : null;
    }
    const section = this.store.sectionById(target.id);
    return section
      ? (section.rule ?? {
          op: section.prerequisiteMode ?? 'AND',
          operands: (section.prerequisiteSectionIds ?? []).map(elementId => ({ elementId })),
        })
      : null;
  }

  readonly batchActive = signal(false);
  readonly batchPhase = signal<'sources' | 'target'>('sources');
  readonly batchSources = signal<readonly LearningMapEndpoint[]>([]);
  readonly batchTarget = signal<LearningMapEndpoint | null>(null);
  readonly batchOperator = signal<PrerequisiteMode>('AND');
  readonly batchError = signal('');
  readonly batchReadOnlyRetry = signal(false);
  readonly batchOptions = computed(() => [
    ...this.allSections().map(section => ({
      id: section.id,
      kind: 'section' as const,
      name: section.name,
    })),
    ...this.nodes().map(node => ({ id: node.id, kind: 'node' as const, name: node.name })),
  ]);
  readonly batchOperatorOptions = computed<GenericSelectOption[]>(() => [
    { value: 'AND', label: this.i18n.t('graphEditor.batch.and') },
    { value: 'OR', label: this.i18n.t('graphEditor.batch.or') },
  ]);
  readonly batchSourceNames = computed(() =>
    this.batchSources()
      .map(source => this.nameOf(source.id, source.kind))
      .join(', '),
  );
  readonly batchOperatorLabel = computed(() =>
    this.i18n.t(this.batchOperator() === 'AND' ? 'graphEditor.batch.and' : 'graphEditor.batch.or'),
  );
  readonly batchSelectedKeys = computed(() =>
    this.batchSources().map(source => `${source.kind}:${source.id}`),
  );
  readonly batchTargetOptions = computed<GenericSelectOption[]>(() => [
    { value: '', label: this.i18n.t('graphEditor.batch.chooseTarget') },
    ...this.batchOptions().map(item => ({ value: `${item.kind}:${item.id}`, label: item.name })),
  ]);

  startBatch(owner: LearningMapEndpoint | null = null): void {
    if (this.savingOwner()) return;
    this.mode.set('select');
    this.pickOwner.set(null);
    this.batchSources.set([]);
    this.batchTarget.set(owner);
    this.batchPhase.set('sources');
    this.batchOperator.set('AND');
    this.batchError.set('');
    this.batchReadOnlyRetry.set(false);
    this.batchActive.set(true);
    if (this.isMobile()) this.mobilePanel.set(null);
    this.announce('graphEditor.batch.instructions');
    this.focusAfterRender('#batch-heading');
  }

  cancelBatch(): void {
    if (this.savingOwner()) return;
    this.batchActive.set(false);
    this.batchSources.set([]);
    this.batchTarget.set(null);
    this.batchError.set('');
    this.announce('graphEditor.announce.connectOff');
  }

  batchCanvasPick(endpoint: LearningMapEndpoint): void {
    if (this.batchPhase() === 'target') {
      this.batchTarget.set(endpoint);
      this.batchPhase.set('sources');
      this.announce('graphEditor.batch.targetSelected', {
        name: this.nameOf(endpoint.id, endpoint.kind),
      });
      return;
    }
    this.toggleBatchSource(
      endpoint,
      !this.batchSelectedKeys().includes(`${endpoint.kind}:${endpoint.id}`),
    );
  }

  toggleBatchSource(source: LearningMapEndpoint, checked: boolean): void {
    if (this.savingOwner() || this.batchReadOnlyRetry()) return;
    const target = this.batchTarget();
    if (checked && target) {
      const verdict = this.validateCanvasConnection(source, target);
      if (!verdict.allowed) {
        this.batchError.set(verdict.reason);
        this.liveAlert.set(verdict.reason);
        return;
      }
    }
    const remaining = this.batchSources().filter(
      item => item.id !== source.id || item.kind !== source.kind,
    );
    this.batchSources.set(checked ? [...remaining, source] : remaining);
    this.batchError.set('');
    this.announce('graphEditor.batch.selectedCount', { count: this.batchSources().length });
  }

  nameOfBatch(item: LearningMapEndpoint): string {
    return this.nameOf(item.id, item.kind);
  }

  setBatchTarget(value: string): void {
    const item = this.batchOptions().find(
      candidate => `${candidate.kind}:${candidate.id}` === value,
    );
    this.batchTarget.set(item ? { id: item.id, kind: item.kind } : null);
    this.batchError.set('');
  }

  setBatchOperator(value: string): void {
    if (value === 'AND' || value === 'OR') this.batchOperator.set(value);
  }

  saveBatch(): void {
    if (this.savingOwner() || this.refreshingConnection()) return;
    const target = this.batchTarget();
    const sources = this.batchSources();
    if (!target || !sources.length) return;
    if (this.batchReadOnlyRetry()) {
      this.refreshingConnection.set(true);
      this.store.reloadConfirmed(
        () => {
          this.refreshingConnection.set(false);
          this.batchReadOnlyRetry.set(false);
          this.cancelBatch();
          this.announce('graphEditor.save.saved');
        },
        () => {
          this.refreshingConnection.set(false);
          this.batchError.set(this.i18n.t('graphEditor.save.refreshFailed'));
        },
      );
      return;
    }
    for (const source of sources) {
      const verdict = this.validateCanvasConnection(source, target);
      if (!verdict.allowed) {
        this.batchError.set(verdict.reason);
        this.liveAlert.set(verdict.reason);
        return;
      }
    }
    const previous = this.connectionRule(target);
    if (!previous) return;
    const leaves: RuleNode[] = sources.map(source => ({
      elementId: source.id,
      elementType: source.kind === 'node' ? 'NODE' : 'SECTION',
    }));
    const hasPrevious = previous.operands.length > 0 || previous.minXp !== undefined;
    const newGroup: RuleGroup = { op: this.batchOperator(), operands: leaves };
    const rule: RuleGroup = hasPrevious ? { op: 'AND', operands: [previous, newGroup] } : newGroup;
    this.batchError.set('');
    this.announce('graphEditor.save.saving');
    this.session.saveConnectionRule(
      target.id,
      target.kind,
      rule,
      () => {
        this.cancelBatch();
        this.announce('graphEditor.save.saved');
        afterNextRender(() => this.graphCanvas()?.focusElement(target), {
          injector: this.injector,
        });
      },
      error => {
        const reason =
          error === 'refresh-failed'
            ? this.i18n.t('graphEditor.save.refreshFailed')
            : roadmapErrorMessage(error, this.i18n.t('graphEditor.save.failed'), this.i18n);
        this.batchReadOnlyRetry.set(error === 'refresh-failed');
        this.batchError.set(reason);
        this.liveAlert.set(reason);
      },
    );
  }

  readonly pickOwner = signal<LearningMapEndpoint | null>(null);
  readonly pendingSectionRemoval = signal<InspectorConnection | null>(null);
  readonly removalError = signal('');
  readonly activeEndpoint = computed<LearningMapEndpoint | null>(() => {
    const section = this.selectedUnitId();
    if (section) return { id: section, kind: 'section' };
    const node = this.selectedId();
    return node ? { id: node, kind: 'node' } : null;
  });
  readonly inspectorConnections = computed<readonly InspectorConnection[]>(() => {
    const active = this.activeEndpoint();
    if (!active) return [];
    const owners: LearningMapEndpoint[] = [
      ...this.nodes().map(node => ({ id: node.id, kind: 'node' as const })),
      ...this.allSections().map(section => ({ id: section.id, kind: 'section' as const })),
    ];
    return owners.flatMap(owner => {
      const rule = this.connectionRule(owner);
      if (!rule) return [];
      return ruleLeavesTyped(rule, owner.kind)
        .filter(
          leaf =>
            (owner.id === active.id && owner.kind === active.kind) ||
            (leaf.id === active.id && leaf.kind === active.kind),
        )
        .map(leaf => ({
          ownerId: owner.id,
          ownerKind: owner.kind,
          leafId: leaf.id,
          leafKind: leaf.kind,
          name:
            owner.id === active.id && owner.kind === active.kind
              ? this.nameOf(leaf.id, leaf.kind)
              : this.nameOf(owner.id, owner.kind),
        }));
    });
  });
  readonly inspectorPrerequisites = computed(() => {
    const active = this.activeEndpoint();
    return this.inspectorConnections().filter(
      item => item.ownerId === active?.id && item.ownerKind === active.kind,
    );
  });
  readonly inspectorDependents = computed(() => {
    const active = this.activeEndpoint();
    return this.inspectorConnections().filter(
      item => item.leafId === active?.id && item.leafKind === active.kind,
    );
  });

  startPickMode(): void {
    const owner = this.activeEndpoint();
    if (owner) this.startBatch(owner);
  }

  cancelPickMode(): void {
    if (this.batchActive()) {
      this.cancelBatch();
      return;
    }
    if (!this.pickOwner()) return;
    this.pickOwner.set(null);
    this.announce('graphEditor.announce.connectOff');
  }

  pickCandidate(source: LearningMapEndpoint): void {
    const target = this.pickOwner();
    if (!target) return;
    const verdict = this.validateCanvasConnection(source, target);
    if (!verdict.allowed) {
      this.liveAlert.set(verdict.reason);
      return;
    }
    this.pickOwner.set(null);
    this.onConnectionRequested({
      sourceId: source.id,
      sourceKind: source.kind,
      targetId: target.id,
      targetKind: target.kind,
    });
  }

  confirmSectionRemoval(): void {
    const connection = this.pendingSectionRemoval();
    this.pendingSectionRemoval.set(null);
    if (connection) this.removeSavedConnection(connection);
  }

  removeEdgeFromCanvas(connection: Omit<InspectorConnection, 'name'>): void {
    const edge = this.relations().find(
      relation =>
        relation.kind === 'requires' &&
        relation.targetId === connection.ownerId &&
        (relation.targetKind ?? 'node') === connection.ownerKind &&
        relation.sourceId === connection.leafId &&
        (relation.sourceKind ?? 'node') === connection.leafKind,
    );
    if (!edge) {
      this.removalError.set(this.i18n.t('graphEditor.save.invalid'));
      this.liveAlert.set(this.removalError());
      return;
    }
    this.removeSavedConnection(connection, success => {
      if (!success) {
        afterNextRender(() => this.graphCanvas()?.focusRelation(edge.key), {
          injector: this.injector,
        });
        return;
      }
      this.closeEdgeEditor(false);
      this.mode.set('select');
      if (connection.ownerKind === 'node') this.onSelectNode({ id: connection.ownerId });
      else {
        this.selectedId.set(null);
        this.selectedUnitId.set(connection.ownerId);
        this.openContextualPanel();
      }
      this.announce('graphEditor.save.saved');
      afterNextRender(
        () =>
          this.graphCanvas()?.focusElement({ id: connection.ownerId, kind: connection.ownerKind }),
        { injector: this.injector },
      );
    });
  }

  removeSavedConnection(
    connection: Omit<InspectorConnection, 'name'>,
    completed?: (success: boolean) => void,
  ): void {
    const owner: LearningMapEndpoint = { id: connection.ownerId, kind: connection.ownerKind };
    if (this.savingOwner()) {
      const reason = this.i18n.t('graphEditor.save.busy');
      this.removalError.set(reason);
      this.liveAlert.set(reason);
      completed?.(false);
      return;
    }
    const original = this.connectionRule(owner);
    if (
      !original ||
      !ruleLeavesTyped(original, owner.kind).some(
        leaf => leaf.id === connection.leafId && leaf.kind === connection.leafKind,
      )
    ) {
      this.removalError.set(this.i18n.t('graphEditor.save.invalid'));
      this.liveAlert.set(this.removalError());
      completed?.(false);
      return;
    }
    const remove = (group: RuleGroup): RuleGroup => ({
      ...group,
      operands: group.operands.flatMap<RuleNode>(item => {
        if (isRuleGroup(item)) {
          const next = remove(item);
          return next.operands.length || next.minXp !== undefined ? [next] : [];
        }
        const kind = item.elementType
          ? item.elementType === 'NODE'
            ? 'node'
            : 'section'
          : owner.kind;
        return item.elementId === connection.leafId && kind === connection.leafKind ? [] : [item];
      }),
    });
    const next = remove(original);
    if (owner.kind === 'node' && this.drafts().has(owner.id)) {
      const draft = this.drafts().get(owner.id);
      if (draft) {
        this.commit(removeDraftLeaf(draft, connection.leafId), owner.id);
      }
    }
    this.removalError.set('');
    this.announce('graphEditor.save.saving');
    this.session.saveConnectionRule(
      owner.id,
      owner.kind,
      next,
      () => {
        this.announce('graphEditor.save.saved');
        if (completed) completed(true);
        else
          this.focusAfterRender('app-node-inspector .requirement-list button, #graph-panel-title');
      },
      error => {
        const code =
          error instanceof ApiError || error instanceof RoadmapApiError ? (error.code ?? '') : '';
        const normalizedCode = code.toLowerCase();
        const key = normalizedCode.includes('cycle')
          ? 'cycle'
          : normalizedCode.includes('archived')
            ? 'archived'
            : normalizedCode.includes('containment')
              ? 'containment'
              : normalizedCode.includes('duplicate')
                ? 'duplicate'
                : normalizedCode.includes('invalid') ||
                    normalizedCode.includes('out-of-scope') ||
                    normalizedCode.includes('out_of_scope')
                  ? 'invalid'
                  : normalizedCode.includes('malformed') ||
                      normalizedCode.includes('too-deep') ||
                      normalizedCode.includes('too_deep') ||
                      normalizedCode.includes('empty-group')
                    ? 'malformed'
                    : 'failed';
        const status =
          error instanceof ApiError
            ? error.problem.status
            : error instanceof RoadmapApiError
              ? error.status
              : null;
        this.removalError.set(
          this.i18n.t(
            error === 'refresh-failed'
              ? 'graphEditor.save.refreshFailed'
              : status === 403
                ? 'graphEditor.save.forbidden'
                : `graphEditor.save.${key}`,
          ),
        );
        this.liveAlert.set(this.removalError());
        completed?.(false);
      },
    );
  }

  readonly validateCanvasConnection = (
    source: LearningMapEndpoint,
    target: LearningMapEndpoint,
  ): LearningMapConnectionValidation => {
    if (this.savingOwner() || this.refreshingConnection())
      return { allowed: false, reason: this.i18n.t('graphEditor.save.busy') };
    if (target.kind === 'node' && this.drafts().has(target.id)) {
      return { allowed: false, reason: this.i18n.t('graphEditor.save.unsaved') };
    }
    const rule = this.connectionRule(target);
    if (!rule) return { allowed: false, reason: this.reasonText(['missing']) };
    const contains = (item: RuleNode): boolean =>
      isRuleGroup(item)
        ? item.operands.some(contains)
        : item.elementId === source.id &&
          (item.elementType ?? (target.kind === 'node' ? 'NODE' : 'SECTION')) ===
            (source.kind === 'node' ? 'NODE' : 'SECTION');
    if (contains(rule)) {
      return { allowed: false, reason: this.i18n.t('graphEditor.save.duplicate') };
    }
    const verdict = this.policy()(target, source);
    return verdict.allowed
      ? { allowed: true, reason: '' }
      : { allowed: false, reason: this.reasonText(verdict.reasons) };
  };

  onConnectionRequested(request: LearningMapConnectionRequest): void {
    const source: LearningMapEndpoint = { id: request.sourceId, kind: request.sourceKind };
    const target: LearningMapEndpoint = { id: request.targetId, kind: request.targetKind };
    const verdict = this.validateCanvasConnection(source, target);
    if (!verdict.allowed) {
      this.liveAlert.set(verdict.reason);
      return;
    }
    const previous = this.connectionRule(target);
    if (!previous) return;
    const rule: RuleGroup = {
      ...previous,
      operands: [
        ...previous.operands,
        { elementId: source.id, elementType: source.kind === 'node' ? 'NODE' : 'SECTION' },
      ],
    };
    this.connectionRetry.set(null);
    this.connectionError.set('');
    this.announce('graphEditor.save.saving');
    this.session.saveConnectionRule(
      target.id,
      target.kind,
      rule,
      () => this.announce('graphEditor.save.saved'),
      error => {
        this.connectionRetry.set(request);
        this.refreshRetry.set(error === 'refresh-failed');
        const code =
          error instanceof ApiError || error instanceof RoadmapApiError ? error.code : null;
        const status =
          error instanceof ApiError
            ? error.problem.status
            : error instanceof RoadmapApiError
              ? error.status
              : null;
        const reasons: Record<string, string> = {
          'node.prerequisite-cycle': 'cycle',
          'section.prerequisite-cycle': 'cycle',
          ROADMAP_NODE_PREREQUISITE_CYCLE: 'cycle',
          ROADMAP_SECTION_PREREQUISITE_CYCLE: 'cycle',
          'section.prerequisite-containment': 'containment',
          ROADMAP_SECTION_PREREQUISITE_CONTAINMENT: 'containment',
          'node.prerequisite-duplicate': 'duplicate',
          'rule.duplicate-operand': 'duplicate',
          ROADMAP_NODE_PREREQUISITE_DUPLICATE: 'duplicate',
          'node.prerequisite-invalid': 'invalid',
          'section.prerequisite-invalid': 'invalid',
          'node.prerequisite-out-of-scope': 'invalid',
          ROADMAP_NODE_PREREQUISITE_INVALID: 'invalid',
          ROADMAP_SECTION_PREREQUISITE_INVALID: 'invalid',
          ROADMAP_NODE_PREREQUISITE_OUT_OF_SCOPE: 'invalid',
          'course.archived': 'archived',
          ROADMAP_COURSE_ARCHIVED: 'archived',
          'rule.min-xp-negative': 'malformed',
          'rule.empty-group': 'malformed',
          'rule.too-deep': 'malformed',
          'rule.malformed': 'malformed',
        };
        const key =
          error === 'refresh-failed'
            ? 'refreshFailed'
            : ((code ? reasons[code] : undefined) ?? (status === 403 ? 'forbidden' : 'failed'));
        const reason = this.i18n.t(`graphEditor.save.${key}`);
        this.connectionError.set(reason);
        this.liveAlert.set(reason);
      },
    );
  }

  retryConnection(): void {
    if (this.refreshingConnection()) return;
    if (this.refreshRetry()) {
      this.refreshingConnection.set(true);
      this.announce('graphEditor.save.saving');
      this.store.reloadConfirmed(
        () => {
          this.refreshingConnection.set(false);
          this.refreshRetry.set(false);
          this.connectionRetry.set(null);
          this.connectionError.set('');
          this.announce('graphEditor.save.saved');
        },
        () => {
          this.refreshingConnection.set(false);
          this.liveAlert.set(this.i18n.t('graphEditor.save.refreshFailed'));
        },
      );
      return;
    }
    const request = this.connectionRetry();
    if (request) this.onConnectionRequested(request);
  }

  /** Shared policy of the whole roadmap, for any owner (graph connections included). */
  private readonly policy = computed(() =>
    prerequisitePolicy(this.store.sections(), this.store.connections()),
  );

  /**
   * Every candidate for the active node's rule, unit by unit, with the policy's verdict on each:
   * the popover's rows and units and the save's course order. `null` without a node.
   */
  readonly canvas = computed(() => {
    const id = this.selectedId();
    return id
      ? requirementCanvasOf(this.store.sections(), 'node', id, this.store.connections())
      : null;
  });

  /** Policy verdict for one candidate of the active node; without a node every id is `missing`. */
  private readonly verdictOf = computed(() => {
    const canvas = this.canvas();
    return canvas
      ? canvasVerdictOf(canvas, 'node')
      : (): PrerequisiteVerdict => ({ allowed: false, reasons: ['missing'] });
  });

  /**
   * A node's saved rule read as a draft, invalid leaves kept; `null` for an unknown node. The
   * baseline that drafts are compared with, and what a node without a draft shows.
   */
  private savedDraftOf(ownerId: string): RequirementDraft | null {
    const activity = this.activities().get(ownerId);
    if (!activity) return null;
    // Only the draft is used: every leaf stays, and `invalidLeafIds` judges them on its own.
    return draftFromRule(savedNodeRuleOf(activity, this.store.connections()), new Set()).draft;
  }

  /** The active node's draft, or its saved rule when it has none: what «Desbloqueo» edits. */
  readonly draft = computed<RequirementDraft | null>(() => {
    const id = this.selectedId();
    if (!id) return null;
    return this.drafts().get(id) ?? this.savedDraftOf(id);
  });

  /** Whether the active node has a rule draft: the tab's dot and the footer on «Desbloqueo». */
  readonly dirty = computed(() => {
    const id = this.selectedId();
    return !!id && this.drafts().has(id);
  });

  /** Names of every node with a rule draft: the leave message and the footer status tooltip. */
  readonly dirtyNames = computed(() => [...this.drafts().keys()].map(id => this.nameOf(id)));

  /** Group that receives candidates and new subgroups; resets to the root with the owner. */
  readonly activeGroup = linkedSignal({ source: this.selectedId, computation: () => ROOT_GROUP });

  /**
   * Leaves of the draft the policy refuses now, usually saved before a change elsewhere: they stay
   * visible with a note, and block «Guardar» until removed.
   */
  readonly invalidLeafIds = computed(() => {
    const draft = this.draft();
    return draft ? invalidDraftLeafIds(draft, this.verdictOf()) : [];
  });

  /**
   * Every group of the draft, root first, with its leaves named and the invalid ones annotated with
   * the policy's reason: the source of the group select, the active group and its rows.
   */
  readonly groupViews = computed(() => {
    const draft = this.draft();
    if (!draft) return [];
    const invalid = new Set(this.invalidLeafIds());
    return requirementGroupViews(
      draft,
      id => this.nameOf(id),
      id => this.i18n.t('graphEditor.rule.subgroup', { n: id }),
    ).map(group => ({
      ...group,
      leaves: group.leaves.map(leaf => ({
        ...leaf,
        invalidNote: invalid.has(leaf.id)
          ? this.i18n.t('requirementsPicker.invalidNote', {
              reason: this.reasonText(this.verdictOf()(leaf.id).reasons),
            })
          : '',
      })),
    }));
  });

  /** Connectors and XP wording of `requirementSummary`, for the inspector and the cards alike. */
  private readonly summaryWords = computed(() => ({
    and: this.i18n.t('rulesWizard.group.and'),
    or: this.i18n.t('rulesWizard.group.or'),
    xp: (minXp: number): string => this.i18n.t('graphEditor.rule.xpAtLeast', { xp: minXp }),
  }));

  /** The active draft in words: the status line's tooltip and the selection announcement. */
  readonly summary = computed(() => {
    const draft = this.draft();
    if (!draft) return '';
    return requirementSummary(draft, id => this.nameOf(id), this.summaryWords());
  });

  /**
   * Group whose minimum XP blocked the last save, marked on its XP field; -1 for none. Resets with
   * the selected node and with the next XP edit.
   */
  readonly invalidXpGroup = linkedSignal({ source: this.selectedId, computation: () => -1 });

  // ---------------------------------------------------------------------------------------------
  // «Desbloqueo» tab: automatic, or with requirements, shown step by step.
  // ---------------------------------------------------------------------------------------------

  /**
   * What the teacher picked while the draft asks for nothing; resets with the owner. Any edit of
   * the requirements sets `rules`, so removing the last one stays in «Con requisitos»;
   * «Descartar» sets `auto` again.
   */
  private readonly unlockIntent = linkedSignal<string | null, UnlockChoice>({
    source: this.selectedId,
    computation: () => 'auto',
  });

  /** A draft with requirements always reads «Con requisitos»; an open one, the teacher's pick. */
  readonly unlockChoice = computed<UnlockChoice>(() =>
    isOpenDraft(this.draft()) ? this.unlockIntent() : 'rules',
  );

  /**
   * The requirements set aside by «Automático», per node, back if the teacher changes their mind.
   * `drafted` tells whether they were an unsaved draft (put back) or the saved rule (the empty
   * draft is just dropped). Kept per node like the drafts themselves, so visiting another node and
   * coming back still restores them; cleared by «Descartar», by leaving with discard, and once that
   * node's draft asks for something again.
   */
  private readonly stashes = this.session.stashes;

  /** Options of «¿Cómo se desbloquea?». */
  readonly unlockOptions = computed<GenericRadioOption[]>(() => [
    { value: 'auto', label: this.i18n.t('graphEditor.unlock.auto') },
    { value: 'rules', label: this.i18n.t('graphEditor.unlock.rules') },
  ]);

  /** «Cumplimiento»: Todos (AND) and Cualquiera (OR); the operator shows only in the tooltip. */
  readonly matchOptions = computed<GenericSegmentedOption[]>(() => [
    { value: 'AND', label: this.i18n.t('graphEditor.unlock.all') },
    { value: 'OR', label: this.i18n.t('graphEditor.unlock.any') },
  ]);

  /** Groups of the draft for «Grupo de requisitos», shown only once there is more than one. */
  readonly groupOptions = computed<GenericSelectOption[]>(() =>
    this.groupViews().map(group => ({ value: String(group.id), label: this.groupTitle(group.id) })),
  );

  /**
   * The group being edited: its mode, minimum XP, requirements and subgroups. Falls back to the
   * root when the active id is gone; each subgroup carries its mode and size for its row.
   */
  readonly activeGroupView = computed(() => {
    const groups = this.groupViews();
    const active = groups.find(group => group.id === this.activeGroup()) ?? groups[0] ?? null;
    if (!active) return null;
    return {
      ...active,
      subgroups: active.groups.map(child => {
        const view = groups.find(group => group.id === child.id);
        return {
          id: child.id,
          title: this.groupTitle(child.id),
          mode: this.i18n.t(
            view?.op === 'OR' ? 'graphEditor.unlock.any' : 'graphEditor.unlock.all',
          ),
          count: (view?.leaves.length ?? 0) + (view?.groups.length ?? 0),
        };
      }),
    };
  });

  /**
   * One status line under the name: «🔒 2 requisitos · Todos · ≥ 100 XP», from the draft being
   * edited. The whole rule in words goes in its tooltip.
   */
  readonly unlockState = computed(() => {
    const draft = this.draft();
    if (!draft || isOpenDraft(draft)) {
      return {
        locked: false,
        text: this.i18n.t(
          this.unlockChoice() === 'rules'
            ? 'graphEditor.unlock.stateEmpty'
            : 'graphEditor.unlock.stateAuto',
        ),
        full: '',
      };
    }
    const count = draftLeafIds(draft).length;
    const xp = Number(draft.minXpText);
    const parts = [
      count > 0
        ? this.i18n.t(
            count === 1 ? 'graphEditor.unlock.countOne' : 'graphEditor.unlock.countMany',
            { n: count },
          )
        : '',
      // The mode is only worth saying when there is more than one requirement to combine.
      count > 1
        ? this.i18n.t(draft.op === 'OR' ? 'graphEditor.unlock.any' : 'graphEditor.unlock.all')
        : '',
      xp > 0 ? this.i18n.t('graphEditor.rule.xpAtLeast', { xp }) : '',
    ].filter(Boolean);
    return { locked: true, text: parts.join(' · '), full: this.summary() };
  });

  /**
   * «¿Cómo se desbloquea?». «Automático» empties the draft (an unsaved change, discardable) and
   * keeps what it had; «Con requisitos» brings it back. Never calls the store; the teacher saves
   * with «Guardar». Picking the current choice, or a press without a node, does nothing.
   */
  setUnlockChoice(value: string): void {
    const choice: UnlockChoice = value === 'rules' ? 'rules' : 'auto';
    const id = this.selectedId();
    const draft = this.draft();
    if (!id || !draft || choice === this.unlockChoice()) return;
    this.unlockIntent.set(choice);
    if (choice === 'auto') {
      this.pickerOpen.set(false);
      this.closePicker();
      // Nothing to set aside: the draft already asks for nothing.
      if (isOpenDraft(draft)) return;
      this.session.setStash(id, { draft, drafted: this.drafts().has(id) });
      this.commit({ op: 'AND', minXpText: '', operands: [] });
      this.activeGroup.set(ROOT_GROUP);
      return;
    }
    const stash = this.stashes().get(id);
    this.session.setStash(id, null);
    // Nothing was set aside: «Con requisitos» starts from the empty draft.
    if (!stash) return;
    // A stashed draft is written back; a stashed saved rule returns by dropping the empty draft.
    if (stash.drafted) this.commit(stash.draft);
    else this.dropDraft(id);
  }

  /** «Cumplimiento» of the active group. */
  setMatch(value: string): void {
    this.setOp(this.activeGroupView()?.id ?? ROOT_GROUP, value);
  }

  /** «Grupo de requisitos» select: the group id as text; anything else is ignored. */
  setActiveGroupValue(value: string): void {
    const id = Number(value);
    if (Number.isInteger(id)) this.setActiveGroup(id);
  }

  /** «Principal» for the root group, «Subgrupo N» for the others. */
  groupTitle(groupId: number): string {
    return groupId === ROOT_GROUP
      ? this.i18n.t('graphEditor.rule.root')
      : this.i18n.t('graphEditor.rule.subgroup', { n: groupId });
  }

  /**
   * A card pressed on the map, ignored in «Relacionar», where a press relates instead. Opens the
   * node view: closes the unit and relation views and the popover, clears the last save status
   * and announces the node with its rule. The previous node's draft stays.
   */
  onSelectNode(node: { readonly id: string }): void {
    if (this.batchActive()) {
      this.batchCanvasPick({ id: node.id, kind: 'node' });
      return;
    }
    if (this.pickOwner()) {
      this.pickCandidate({ id: node.id, kind: 'node' });
      return;
    }
    if (this.mode() === 'connect') return;
    this.selectedUnitId.set(null);
    this.selectedId.set(node.id);
    this.closeEdgeEditor(false);
    this.openContextualPanel();
    this.closePicker();
    const owner = this.nodesById().get(node.id);
    if (owner) {
      this.announce('graphEditor.announce.selected', {
        name: owner.name,
        unit: owner.unitName,
        rule: this.summary() || this.i18n.t('requirementsPicker.summaryEmpty'),
      });
    }
  }

  /**
   * A subgroup row or the group select: that group receives new requirements and shows its rows.
   * Changes nothing in the draft.
   */
  setActiveGroup(groupId: number): void {
    this.activeGroup.set(groupId);
    this.announce('requirementsPicker.announce.activeGroup', { group: this.groupTitle(groupId) });
  }

  /** Sets a group's mode in the draft; any value other than `OR` means `AND`. */
  setOp(groupId: number, value: string): void {
    const op: PrerequisiteMode = value === 'OR' ? 'OR' : 'AND';
    this.edit(draft => setDraftOp(draft, groupId, op));
  }

  /**
   * «XP mínimo» of a group, typed into the draft as text; it is only validated on save, so the
   * error from the last save clears with the typing.
   */
  setXp(groupId: number, text: string): void {
    this.invalidXpGroup.set(-1);
    this.edit(draft => setDraftMinXp(draft, groupId, text));
  }

  /** × on a requirement row: takes it out of the draft; a group left empty goes too. */
  removeLeaf(id: string): void {
    this.edit(draft => removeDraftLeaf(draft, id));
    this.announce('graphEditor.announce.leafRemoved', { name: this.nameOf(id) });
  }

  /** × on a subgroup row: removes the group and keeps its requirements where it was. */
  removeGroup(groupId: number): void {
    this.edit(draft => dissolveDraftGroup(draft, groupId));
    this.announce('requirementsPicker.announce.groupRemoved', { n: groupId });
  }

  /**
   * «Crear grupo»: an empty OR group inside the active one, which becomes active. An empty group
   * is dropped when the rule is built, so it is never sent as such. Never calls the store.
   */
  addSubgroup(): void {
    const draft = this.draft();
    if (!draft) return;
    const created = addEmptyDraftGroup(draft, this.activeGroup(), 'OR');
    if (!created) return;
    this.commit(created.draft);
    this.activeGroup.set(created.groupId);
    this.announce('graphEditor.announce.subgroupAdded', {
      group: this.groupTitle(created.groupId),
    });
  }

  /**
   * «Descartar» on «Desbloqueo»: throws the owner's draft away; the saved rule shows again. Also
   * forgets the «Automático» stash and closes the popover. Never calls the store.
   */
  discard(): void {
    const id = this.selectedId();
    if (!id) return;
    this.dropDraft(id);
    this.unlockIntent.set('auto');
    this.session.setStash(id, null);
    this.closePicker();
    this.announce('graphEditor.announce.discarded');
  }

  /**
   * Removes one node's draft, so its saved rule shows again. When it is the open node the root
   * becomes the active group; a stale save status clears.
   */
  private dropDraft(ownerId: string): void {
    this.session.dropDraft(ownerId);
    if (ownerId === this.selectedId()) this.activeGroup.set(ROOT_GROUP);
  }

  /**
   * «Guardar» on «Desbloqueo»: revalidates every leaf and minimum XP, then sends the draft with the
   * store's rule endpoint. The draft is cleared only when the service confirms; a failure keeps it
   * and shows the error in the footer and the alert region. An invalid prerequisite or minimum XP
   * blocks the save the same way, before anything is sent (the first invalid XP field is marked).
   * Nothing happens without a node or while another rule save is in flight.
   */
  save(): void {
    const id = this.selectedId();
    const draft = this.draft();
    if (!id || !draft || this.savingOwner()) return;
    if (this.invalidLeafIds().length > 0) {
      this.failSave(this.i18n.t('requirementsPicker.invalidBlock'));
      return;
    }
    const invalidXp = invalidMinXpGroupIds(draft);
    if (invalidXp.length > 0) {
      this.invalidXpGroup.set(invalidXp[0]);
      this.failSave(this.i18n.t('requirementsPicker.xpInvalid'));
      return;
    }
    const rule = this.ruleOf(draft);
    // A rule the backend would refuse (an empty nested group, too deep) never leaves the screen.
    const problem = this.ruleProblemOf(rule);
    if (problem) {
      this.failSave(problem);
      return;
    }
    this.session.saveRules(
      id,
      rule,
      () => this.announce('graphEditor.announce.saved', { name: this.nameOf(id) }),
      () => this.failSave(this.i18n.t('graphEditor.status.saveFailed'), id),
    );
  }

  /**
   * Shows a refused or failed rule save in that node's footer and in the alert region; the draft
   * stays. `ownerId` is the node whose save failed, which may no longer be the open one.
   */
  private failSave(message: string, ownerId = this.selectedId()): void {
    if (ownerId) this.session.setSaveState(ownerId, 'error', message);
    this.liveAlert.set(message);
  }

  /** The draft as the wire rule, with the leaves in course order (not the order they were added). */
  private ruleOf(draft: RequirementDraft): RuleGroup {
    const canvas = this.canvas();
    const order = new Map(
      canvas ? requirementItemsOf(canvas).map(item => [item.id, item.index]) : [],
    );
    return draftToRule(draft, itemId => order.get(itemId) ?? 0);
  }

  /**
   * Why the backend would refuse a rule, in words, or `''`: an empty group nested below another
   * one (`draftToRule` only drops empty groups at the root), a group repeating a requirement or
   * nesting deeper than allowed. The minimum XP has its own check and message.
   */
  private ruleProblemOf(rule: RuleGroup): string {
    const issue = validateRule(rule).find(candidate => candidate.code !== 'invalid-min-xp');
    return issue ? this.i18n.t(`graphEditor.rule.issue.${issue.code}`) : '';
  }

  /** The open node's draft problem, if any: it disables «Guardar» and is shown in the footer. */
  readonly ruleProblem = computed(() => {
    const draft = this.draft();
    return draft && this.dirty() ? this.ruleProblemOf(this.ruleOf(draft)) : '';
  });

  /**
   * Applies a change to the active owner's draft (or to its saved rule, which becomes a draft).
   * Never calls the store; the teacher saves with «Guardar».
   */
  private edit(change: (draft: RequirementDraft) => RequirementDraft): void {
    const draft = this.draft();
    if (!draft) return;
    // Editing requirements keeps «Con requisitos» even when the last one is removed.
    this.unlockIntent.set('rules');
    this.commit(change(draft));
  }

  /**
   * Writes a draft; one that equals the saved rule again is dropped, so nothing reads as unsaved.
   * `ownerId` defaults to the active node; a relation drawn or removed on the map writes its
   * target's draft instead. Apart from this, only `dropDraft`, a confirmed save and leaving the
   * page change `drafts`.
   */
  private commit(draft: RequirementDraft, ownerId = this.selectedId()): void {
    if (!ownerId) return;
    this.session.commit(ownerId, draft, this.savedDraftOf(ownerId));
    // A dissolved or emptied group can no longer receive requirements: back to the root.
    if (ownerId === this.selectedId() && !draftHasGroup(draft, this.activeGroup())) {
      this.activeGroup.set(ROOT_GROUP);
    }
  }

  // ---------------------------------------------------------------------------------------------
  // «Agregar requisito»: a popover that searches first and filters by unit, never every unit open.
  // ---------------------------------------------------------------------------------------------

  /**
   * Whether the «+ Agregar» popover is open. Closed by «Listo», «+ Crear grupo», selecting a node,
   * «Descartar», «Automático» and opening a rule from the relation view.
   */
  readonly pickerOpen = signal(false);
  /** The popover's «Unidad» filter; resets to every unit with the selected node. */
  readonly unitFilter = linkedSignal({ source: this.selectedId, computation: () => ALL_UNITS });
  /** The popover's search text; resets with the selected node. */
  readonly pickerQuery = linkedSignal({ source: this.selectedId, computation: () => '' });

  /** Every prerequisite of the active draft, in any group: marks rows «Ya está en la regla». */
  readonly leafIds = computed(() => {
    const draft = this.draft();
    return draft ? draftLeafIds(draft) : [];
  });

  /** «Unidad» options: every unit, then each unit that has at least one candidate. */
  readonly unitOptions = computed<GenericSelectOption[]>(() => [
    { value: ALL_UNITS, label: this.i18n.t('graphEditor.picker.allUnits') },
    ...(this.canvas()?.units ?? [])
      .filter(unit => unit.items.length > 0)
      .map(unit => ({ value: unit.id, label: unit.name })),
  ]);

  /** Every candidate matching the search and the unit: addable first, refused ones last. */
  private readonly pickerMatches = computed(() => {
    const query = searchable(this.pickerQuery());
    const filter = this.unitFilter();
    const inRule = new Set(this.leafIds());
    const rows = (this.canvas()?.units ?? [])
      .filter(unit => filter === ALL_UNITS || unit.id === filter)
      .flatMap(unit =>
        unit.items
          // The node being edited is never offered as its own requirement.
          .filter(item => !item.self)
          .map(item => {
            const node = this.nodesById().get(item.id);
            const added = inRule.has(item.id);
            return {
              id: item.id,
              name: item.name,
              meta: [node ? this.typeLabel(node) : '', unit.name].filter(Boolean).join(' · '),
              added,
              allowed: item.eligible && !added,
              reason: item.eligible || added ? '' : this.reasonText(item.reasons),
            };
          }),
      )
      .filter(row => !query || searchable(`${row.name} ${row.meta}`).includes(query));
    // Addable, then already in the rule, then refused; the sort is stable, so canvas order holds.
    const rank = (row: { allowed: boolean; added: boolean }): number =>
      row.allowed ? 0 : row.added ? 1 : 2;
    return rows.sort((a, b) => rank(a) - rank(b));
  });

  /** A short list: the teacher refines the search instead of scrolling hundreds of rows. */
  readonly pickerResults = computed(() => this.pickerMatches().slice(0, PICKER_LIMIT));
  /** Every match before the cap: the results count and «refiná la búsqueda». */
  readonly pickerTotal = computed(() => this.pickerMatches().length);

  /** The popover's own open and close: its trigger, a click outside, Escape. */
  setPickerOpen(open: boolean): void {
    this.pickerOpen.set(open);
  }

  /** The popover's «Unidad» select. */
  setUnitFilter(value: string): void {
    this.unitFilter.set(value);
  }

  /**
   * One click adds the node to the active group; the popover stays open to add more. A refusal by
   * the policy (revalidated now) is announced in the alert region and adds nothing; a node
   * already in the rule changes nothing. Never calls the store.
   */
  addRequirement(id: string): void {
    const draft = this.draft();
    if (!draft) return;
    const target = this.activeGroup();
    const result = applyCandidateBatch(draft, [id], target, 'active', this.verdictOf());
    if (!result.ok) {
      this.liveAlert.set(this.i18n.t('requirementsPicker.announce.batchRejected'));
      return;
    }
    if (result.added.length === 0) return;
    this.unlockIntent.set('rules');
    this.commit(result.draft);
    this.announce('graphEditor.announce.leafAdded', {
      name: this.nameOf(id),
      group: this.groupTitle(result.groupId ?? target),
    });
  }

  /**
   * «Crear grupo» at the foot of the popover: an empty subgroup that becomes active. The popover
   * closes, and the choice stays «Con requisitos» while the new group is empty.
   */
  createGroup(): void {
    this.pickerOpen.set(false);
    this.unlockIntent.set('rules');
    this.addSubgroup();
  }

  /** «Listo», and every change of view that should not leave the popover floating. */
  closePicker(): void {
    this.pickerOpen.set(false);
  }

  /** The rule's requirements, capped at a few rows until «+ N más». Resets with the owner. */
  readonly showAllRequirements = linkedSignal({
    source: this.selectedId,
    computation: () => false,
  });

  /**
   * Rows of «REQUISITOS» for the active group: its prerequisites (with an invalid note when the
   * policy refuses them), then its subgroups (mode and size); a subgroup row opens that group.
   */
  readonly requirementRows = computed(() => {
    const group = this.activeGroupView();
    if (!group) return [];
    return [
      ...group.leaves.map(leaf => ({
        kind: 'leaf' as const,
        key: `leaf-${leaf.id}`,
        id: leaf.id,
        groupId: -1,
        name: leaf.name,
        note: leaf.invalidNote,
      })),
      ...group.subgroups.map(sub => ({
        kind: 'group' as const,
        key: `group-${sub.id}`,
        id: '',
        groupId: sub.id,
        name: sub.title,
        note: this.i18n.t('graphEditor.unlock.subgroupMeta', { mode: sub.mode, n: sub.count }),
      })),
    ];
  });

  /** The first `REQUIREMENT_ROWS` rows, or every row once «+ N más» was pressed. */
  readonly visibleRequirementRows = computed(() =>
    this.showAllRequirements()
      ? this.requirementRows()
      : this.requirementRows().slice(0, REQUIREMENT_ROWS),
  );

  /** The N of «+ N más»; 0 hides the link. */
  readonly hiddenRequirementCount = computed(
    () => this.requirementRows().length - this.visibleRequirementRows().length,
  );

  // ---------------------------------------------------------------------------------------------
  // Connect mode: the map proposes source → target; the quick picker next to the drop (or the
  // inspector, after «Más opciones…») picks the type and creates it.
  // ---------------------------------------------------------------------------------------------

  /** The relation being created: set by a drop on the map, cleared once created or cancelled. */
  readonly pending = signal<PendingConnection | null>(null);
  /** Type for the pending relation: the first allowed one at the drop, then the teacher's pick. */
  readonly pendingType = signal<CatalogRelationType>('REQUIRES');
  /** Why the last attempt to create it was refused or failed; cleared by a new drop or type. */
  readonly pendingError = signal('');
  /** An informational relation being saved: disables the create buttons. */
  readonly pendingBusy = this.session.pendingBusy;

  /** «Nueva relación: «A» → «B»». The current template does not bind it. */
  readonly pendingText = computed(() => {
    const pending = this.pending();
    return pending
      ? this.i18n.t('graphEditor.pending.pair', {
          source: this.nameOf(pending.from),
          target: this.nameOf(pending.to),
        })
      : '';
  });

  /** Where the quick type picker opens (viewport pixels, kept inside the map). */
  readonly pendingAnchor = signal<{ x: number; y: number } | null>(null);
  /** «Más opciones…»: the pending relation is configured in the inspector instead. */
  readonly pendingInInspector = signal(false);

  /** The quick picker shows while a pending relation is not moved to the inspector. */
  readonly popoverAnchor = computed(() =>
    this.pending() && !this.pendingInInspector() ? this.pendingAnchor() : null,
  );

  /**
   * Both ends of the pending relation being configured in the inspector; `null` hides the new
   * relation view.
   */
  readonly pendingEnds = computed(() => {
    const pending = this.pending();
    if (!pending || !this.pendingInInspector()) return null;
    // Same orientation as the saved relation view (`edgeView`): a requirement reads «dependent ↓
    // Requiere prerequisite»; an informational relation reads «source ↓ type target», with ↕ when
    // it has no direction.
    const requires = this.pendingType() === 'REQUIRES';
    return {
      top: this.nameOf(requires ? pending.to : pending.from),
      bottom: this.nameOf(requires ? pending.from : pending.to),
      arrow: this.pendingType() === 'RELATED_TO' ? '↕' : '↓',
    };
  });

  /**
   * What a relation from `from` to `to` can be right now, per type, with the reason when not.
   * Direction follows the map: `from` is the prerequisite side, so «Requiere» reads
   * «to requires from». Nothing here persists: the backend stays the final authority.
   */
  optionsFor(from: string, to: string): RelationOption[] {
    const source = this.nameOf(from);
    const target = this.nameOf(to);
    const endpoints = this.nodes().map(node => ({ id: node.id, kind: 'node' }));
    const links = this.relations().map(relation => ({
      nodeOriginId: relation.sourceId,
      nodeDestinationId: relation.targetId,
      relationType: relation.type,
    }));
    return CREATEABLE_RELATION_TYPES.map(type => {
      const label = this.i18n.t(CATALOG_RELATION_LABEL_KEY[type]);
      const sentence = this.i18n.t(`graphEditor.pending.sentence.${type}`, { source, target });
      if (from === to) {
        return { type, label, sentence, allowed: false, reason: this.reasonText(['self']) };
      }
      if (type === 'REQUIRES') {
        const verdict = this.policy()({ kind: 'node', id: to }, { kind: 'node', id: from });
        // A duplicate is checked against the target's draft, not only its saved rule.
        const draft = this.drafts().get(to) ?? this.savedDraftOf(to);
        if (draft && draftLeafIds(draft).includes(from)) {
          return {
            type,
            label,
            sentence,
            allowed: false,
            reason: this.i18n.t('graphEditor.pending.duplicate'),
          };
        }
        return verdict.allowed
          ? { type, label, sentence, allowed: true, reason: '' }
          : { type, label, sentence, allowed: false, reason: this.reasonText(verdict.reasons) };
      }
      // Informational types: no exact duplicate, then the relation validator.
      const duplicate = this.relations().some(
        relation =>
          relation.type === type && relation.sourceId === from && relation.targetId === to,
      );
      if (duplicate) {
        return {
          type,
          label,
          sentence,
          allowed: false,
          reason: this.i18n.t('graphEditor.pending.duplicate'),
        };
      }
      return validateGraphConnection(from, to, endpoints, links, type)
        ? { type, label, sentence, allowed: true, reason: '' }
        : {
            type,
            label,
            sentence,
            allowed: false,
            reason: this.i18n.t('graphEditor.pending.invalid'),
          };
    });
  }

  /**
   * Drag feedback for the map: a target is valid when at least one type is possible. An arrow
   * function, since the canvas calls it as its `canConnect` input, without `this`.
   */
  readonly isConnectable = (from: string, to: string): boolean =>
    from !== to && this.optionsFor(from, to).some(option => option.allowed);

  /** Every type for the pending pair, allowed or not; empty without a pending relation. */
  readonly pendingOptions = computed(() => {
    const pending = this.pending();
    return pending ? this.optionsFor(pending.from, pending.to) : [];
  });

  /** The three common types offered right at the drop; the rest live under «Más opciones…». */
  readonly quickOptions = computed(() =>
    this.pendingOptions().filter(option => QUICK_RELATION_TYPES.includes(option.type)),
  );

  /** Type select of the new relation view: every type, the refused ones disabled. */
  readonly pendingTypeOptions = computed<GenericSelectOption[]>(() =>
    this.pendingOptions().map(option => ({
      value: option.type,
      label: option.label,
      disabled: !option.allowed,
    })),
  );

  /**
   * The option of the chosen type: its label heads the new relation view, its reason shows under
   * the select when refused, and `allowed` enables «Crear».
   */
  readonly pendingChoice = computed(
    () => this.pendingOptions().find(option => option.type === this.pendingType()) ?? null,
  );

  /**
   * Relations waiting for confirmation, drawn dashed: the pair being typed, and prerequisites
   * already in a rule draft but not saved yet.
   */
  readonly pendingLinks = computed(() => {
    const links: { from: string; to: string }[] = [];
    const pending = this.pending();
    if (pending) links.push({ from: pending.from, to: pending.to });
    for (const [owner, draft] of this.drafts()) {
      const saved = new Set(draftLeafIds(this.savedDraftOf(owner) ?? draft));
      for (const leaf of draftLeafIds(draft)) {
        if (!saved.has(leaf)) links.push({ from: leaf, to: owner });
      }
    }
    return links;
  });

  /**
   * `connect` from the canvas, a drop on a card in «Relacionar» (or two cards pressed in a row):
   * opens the quick picker next to the drop with the first allowed type chosen, announces the
   * pair and focuses the first enabled option. Nothing is created or drafted yet.
   */
  onConnect(edge: LearningMapConnection): void {
    this.pending.set({ from: edge.from, to: edge.to });
    this.pendingError.set('');
    this.pendingInInspector.set(false);
    const width = edge.viewportWidth ?? 0;
    const height = edge.viewportHeight ?? 0;
    // Near the drop, but always fully inside the map: 300 × 260 px leaves room for the picker.
    this.pendingAnchor.set({
      x: Math.max(8, Math.min((edge.x ?? 24) + 12, width - 300)),
      y: Math.max(8, Math.min((edge.y ?? 24) + 12, height - 260)),
    });
    const options = this.optionsFor(edge.from, edge.to);
    this.pendingType.set(options.find(option => option.allowed)?.type ?? 'REQUIRES');
    this.announce('graphEditor.announce.pending', {
      source: this.nameOf(edge.from),
      target: this.nameOf(edge.to),
    });
    this.focusAfterRender('.relation-popover button:not([disabled])');
  }

  /** One click on a type in the picker creates the relation with that type. */
  quickCreate(type: CatalogRelationType): void {
    this.pendingType.set(type);
    this.confirmPending();
  }

  /**
   * «Más opciones…»: moves the pending relation to the inspector with every type, reopening the
   * inspector even if the teacher closed it, and focuses the new relation view's heading.
   */
  openPendingInInspector(): void {
    this.pendingInInspector.set(true);
    this.openContextualPanel();
    this.focusAfterRender('#graph-panel-title');
  }

  /** Type select of the new relation view; a value that is not a catalog type is ignored. */
  setPendingType(value: string): void {
    if (isCatalogRelationType(value)) this.pendingType.set(value);
    this.pendingError.set('');
  }

  /**
   * A type in the quick picker, or «Crear» in the new relation view. A `requires` adds the source
   * to the target's draft root and opens the target's «Desbloqueo» (the teacher saves it with
   * «Guardar»); the other types are saved at once as their own relation. A refusal, or a failed
   * save, keeps the picker or view open with the reason and adds nothing. Nothing happens without
   * a pending relation or while one is being saved.
   */
  confirmPending(): void {
    const pending = this.pending();
    if (!pending || this.pendingBusy()) return;
    const type = this.pendingType();
    if (type === 'REQUIRES') {
      // Revalidated now: the target owns the rule and the source is its candidate prerequisite.
      const verdict = this.policy()(
        { kind: 'node', id: pending.to },
        { kind: 'node', id: pending.from },
      );
      if (!verdict.allowed) {
        this.rejectPending(
          this.i18n.t('courseMap.cannotConnectReason', {
            reason: this.reasonText(verdict.reasons),
          }),
        );
        return;
      }
      const draft = this.drafts().get(pending.to) ?? this.savedDraftOf(pending.to);
      if (!draft) return;
      const result = applyCandidateBatch(
        draft,
        [pending.from],
        ROOT_GROUP,
        'active',
        () => verdict,
      );
      if (result.ok && result.added.length > 0) this.commit(result.draft, pending.to);
      // Either way the target's rule opens, where the drafted prerequisite waits for «Guardar».
      this.pending.set(null);
      this.selectedId.set(pending.to);
      this.tab.set('rule');
      this.announce(
        result.ok && result.added.length > 0
          ? 'graphEditor.announce.requiresDrafted'
          : 'requirementsPicker.announce.batchNothing',
        { source: this.nameOf(pending.from), target: this.nameOf(pending.to) },
      );
      return;
    }
    // Informational types: validated against every relation, then saved with their own command.
    const links = this.relations().map(relation => ({
      nodeOriginId: relation.sourceId,
      nodeDestinationId: relation.targetId,
      relationType: relation.type,
    }));
    const endpoints = this.nodes().map(node => ({ id: node.id, kind: 'node' }));
    if (!validateGraphConnection(pending.from, pending.to, endpoints, links, type)) {
      this.rejectPending(this.i18n.t('graphEditor.pending.invalid'));
      return;
    }
    this.session.addRelation(
      pending.from,
      pending.to,
      type,
      () => {
        this.pending.set(null);
        this.announce('courseMap.connected');
      },
      () => {
        this.rejectPending(this.i18n.t('courseMap.cannotConnect'));
      },
    );
  }

  /**
   * «Cancelar», Escape in the quick picker, and leaving connect mode: drops the whole intent,
   * nothing is created. `announce` is false when leaving «Relacionar», which announces itself.
   */
  cancelPending(announce = true): void {
    if (!this.pending()) return;
    this.pending.set(null);
    this.pendingAnchor.set(null);
    this.pendingInInspector.set(false);
    this.pendingError.set('');
    if (announce) this.announce('graphEditor.announce.pendingCancelled');
  }

  /** Keeps the pending relation and shows why in its picker or view and in the alert region. */
  private rejectPending(message: string): void {
    this.pendingError.set(message);
    this.liveAlert.set(message);
  }

  // ---------------------------------------------------------------------------------------------
  // Edge editor: an arrow on the map or a row of «Conexiones» opens it in the panel, in place of
  // the node's tabs.
  // ---------------------------------------------------------------------------------------------

  /**
   * Key of the relation in the relation view. Cleared by its back arrow and Escape, by selecting a
   * node or a unit, by «Editar regla» and once an informational relation is removed.
   */
  readonly selectedRelationKey = signal<string | null>(null);

  /** The selected relation as currently saved; it closes by itself once the relation is gone. */
  readonly selectedRelation = computed<EditorRelation | null>(() => {
    const key = this.selectedRelationKey();
    return key ? (this.relations().find(relation => relation.key === key) ?? null) : null;
  });

  /** Sentence of the selected relation: the view heading's accessible name, the removal modal. */
  readonly selectedRelationText = computed(() => {
    const relation = this.selectedRelation();
    return relation ? this.relationText(relation) : '';
  });

  /**
   * The relation as two ends and a verb: a requirement reads «dependent ↓ Requiere prerequisite».
   * ORIGEN (`top`) is the node that owns the rule, the opposite of the map's arrow, which points
   * from the prerequisite to the dependent.
   */
  readonly edgeView = computed(() => {
    const relation = this.selectedRelation();
    if (!relation) return null;
    const own = relation.label?.trim() ? relation.label : '';
    const requires = relation.kind === 'requires';
    return {
      top: this.nameOf(requires ? relation.targetId : relation.sourceId),
      bottom: this.nameOf(requires ? relation.sourceId : relation.targetId),
      verb: own || this.i18n.t(CATALOG_RELATION_LABEL_KEY[relation.type]),
      arrow: relation.type === 'RELATED_TO' ? '↕' : '↓',
      hidden: !relation.visible,
    };
  });

  /** Saved values of the informational relation, so a failed save keeps what was typed. */
  private readonly savedEdgeKey = computed(() => {
    const relation = this.selectedRelation();
    return relation ? `${relation.key}|${relation.visible}|${relation.label ?? ''}` : '';
  });

  /** Own label typed for an informational relation; resets when it or its saved values change. */
  readonly edgeLabel = linkedSignal({
    source: this.savedEdgeKey,
    computation: () => untracked(() => this.selectedRelation()?.label ?? ''),
  });

  /** «Visible para el alumno» as ticked for an informational relation; resets like `edgeLabel`. */
  readonly edgeVisible = linkedSignal({
    source: this.savedEdgeKey,
    computation: () => untracked(() => this.selectedRelation()?.visible ?? true),
  });

  /** A save or removal of the informational relation in flight: disables its fields and buttons. */
  readonly edgeSaving = this.session.edgeSaving;
  /** Failure of the last save or removal of the relation; resets with the selected relation. */
  readonly edgeError = linkedSignal({ source: this.selectedRelationKey, computation: () => '' });
  /** Opens the destructive confirmation before an informational relation is removed. */
  readonly confirmRemoveRelation = signal(false);

  /** Whether the label (trimmed) or the visibility differ from what is saved: enables «Guardar». */
  readonly edgeDirty = computed(() => {
    const relation = this.selectedRelation();
    if (!relation) return false;
    return (
      this.edgeLabel().trim() !== (relation.label?.trim() ?? '') ||
      this.edgeVisible() !== relation.visible
    );
  });

  /**
   * Whether the prerequisite of a selected REQUIRES relation is still in its target's draft. When
   * not, the view shows the pending removal with «Deshacer»; the arrow stays until the rule is
   * saved.
   */
  readonly requiresInDraft = computed(() => {
    const relation = this.selectedRelation();
    if (relation?.kind !== 'requires') return false;
    const draft = this.drafts().get(relation.targetId) ?? this.savedDraftOf(relation.targetId);
    return !!draft && draftLeafIds(draft).includes(relation.sourceId);
  });

  /** Name of the selected relation's target node. The current template does not bind it. */
  readonly requiresTargetName = computed(() => {
    const relation = this.selectedRelation();
    return relation ? this.nameOf(relation.targetId) : '';
  });

  /** Name of the selected relation's source node. The current template does not bind it. */
  readonly requiresSourceName = computed(() => {
    const relation = this.selectedRelation();
    return relation ? this.nameOf(relation.sourceId) : '';
  });

  /** Whether the relation is the one in the relation view: a connection row's pressed state. */
  isSelectedRelation(relation: EditorRelation): boolean {
    return this.selectedRelationKey() === relation.key;
  }

  /**
   * A row of «Conexiones», or an arrow on the map: opens the relation view, closing a pending
   * removal confirmation. A second press on the selected row closes the editor, as the pressed
   * state says.
   */
  selectRelation(relation: EditorRelation): void {
    if (this.isSelectedRelation(relation)) {
      this.closeEdgeEditor(true);
      return;
    }
    this.selectedRelationKey.set(relation.key);
    this.openContextualPanel();
    this.edgeSaving.set(false);
    this.confirmRemoveRelation.set(false);
    this.announce('graphEditor.edge.opened', { text: this.relationText(relation) });
  }

  /**
   * Escape and the view's back arrow (the relation view's `back`, which ignores Escape while the
   * removal confirmation is open): back to the node's tabs; `returnFocus` puts focus on the row
   * again. Selecting a node or a unit also calls it, without moving focus.
   */
  closeEdgeEditor(returnFocus: boolean): void {
    const key = this.selectedRelationKey();
    if (!key) return;
    this.selectedRelationKey.set(null);
    this.contextualPanelOpen.set(false);
    this.confirmRemoveRelation.set(false);
    if (returnFocus) this.focusAfterRender(`[data-relation-key="${CSS.escape(key)}"]`);
  }

  /**
   * «Guardar» of an informational relation: its own label (blank falls back to the type) and
   * visibility, saved at once. A failure keeps what was typed and shows the error. Ignored for a
   * REQUIRES relation, one without an id, or while a save is in flight.
   */
  saveRelation(): void {
    const relation = this.selectedRelation();
    if (relation?.kind !== 'info' || !relation.relationId || this.edgeSaving()) return;
    const label = this.edgeLabel().trim();
    this.edgeError.set('');
    this.session.updateRelation(
      relation.relationId,
      { label: label || null, visible: this.edgeVisible() },
      () => {
        this.announce('graphEditor.edge.saved');
      },
      () => {
        this.failEdge('graphEditor.edge.saveFailed');
      },
    );
  }

  /**
   * «Eliminar relación» on an informational relation: asks first, since it is saved at once. A
   * REQUIRES relation goes through `removeRequiresFromDraft` instead.
   */
  requestRemoveRelation(): void {
    if (this.selectedRelation()?.kind === 'info') this.confirmRemoveRelation.set(true);
  }

  /**
   * Confirmation of the removal modal. Removes exactly that informational relation, never every
   * connection between the pair, without waiting for any «Guardar». On success the view closes;
   * a failure keeps it open with the error.
   */
  removeRelation(): void {
    this.confirmRemoveRelation.set(false);
    const relation = this.selectedRelation();
    if (relation?.kind !== 'info' || !relation.relationId || this.edgeSaving()) return;
    const text = this.relationText(relation);
    this.edgeError.set('');
    this.session.removeRelation(
      relation.relationId,
      () => {
        this.selectedRelationKey.set(null);
        this.announce('graphEditor.edge.removed', { text });
        // No element of the current template has this id (the relation list is gone), so this
        // moves focus nowhere.
        this.focusAfterRender('#graph-relations-heading');
      },
      () => {
        this.failEdge('graphEditor.edge.removeFailed');
      },
    );
  }

  /** «Editar regla» of a REQUIRES relation: the target owns the prerequisite, so its rule opens. */
  editRequiresRule(): void {
    const relation = this.selectedRelation();
    if (relation?.kind !== 'requires') return;
    this.openRuleOf(relation.targetId);
  }

  /**
   * «Eliminar relación» on a REQUIRES relation: takes the prerequisite out of the target's draft
   * only, keeping the draft from before in `beforeRemoval` for «Deshacer». Nothing is saved here:
   * the view stays on the relation as pending removal, and the arrow goes once the teacher saves
   * the target's rule with «Guardar».
   */
  removeRequiresFromDraft(): void {
    const relation = this.selectedRelation();
    if (relation?.kind !== 'requires') return;
    const draft = this.drafts().get(relation.targetId) ?? this.savedDraftOf(relation.targetId);
    if (!draft || !draftLeafIds(draft).includes(relation.sourceId)) return;
    this.beforeRemoval.set({ key: relation.key, draft });
    this.commit(removeDraftLeaf(draft, relation.sourceId), relation.targetId);
    // Removing the last requirement leaves an open draft: the target keeps «Con requisitos»
    // instead of falling back to «Automático» while the removal is still pending.
    if (relation.targetId === this.selectedId()) this.unlockIntent.set('rules');
    this.announce('graphEditor.edge.pendingTitle');
  }

  /**
   * The rule's draft right before «Eliminar relación», so «Deshacer» puts it back exactly. Keyed by
   * relation and only one deep: the last removal is the one that can be restored exactly.
   */
  private readonly beforeRemoval = this.session.beforeRemoval;

  /**
   * «Deshacer»: the prerequisite goes back into its rule's draft, so nothing is removed. With the
   * snapshot of this relation the exact draft from before returns, subgroup included, dropping
   * later edits to that rule. Without one the prerequisite is added to the root again, if the
   * policy still allows it; a refusal is announced and changes nothing. Never calls the store.
   */
  undoRemoveRequires(): void {
    const relation = this.selectedRelation();
    if (relation?.kind !== 'requires') return;
    const draft = this.drafts().get(relation.targetId) ?? this.savedDraftOf(relation.targetId);
    // Already back in the rule: nothing to undo.
    if (!draft || draftLeafIds(draft).includes(relation.sourceId)) return;
    const before = this.beforeRemoval();
    this.beforeRemoval.set(null);
    if (before?.key === relation.key) {
      this.commit(before.draft, relation.targetId);
      this.announce('graphEditor.edge.undone');
      return;
    }
    // No snapshot for this relation (removed from the rule tab, or another removal since).
    const verdict = this.policy()(
      { kind: 'node', id: relation.targetId },
      { kind: 'node', id: relation.sourceId },
    );
    const result = applyCandidateBatch(
      draft,
      [relation.sourceId],
      ROOT_GROUP,
      'active',
      () => verdict,
    );
    if (!result.ok) {
      this.liveAlert.set(this.reasonText(verdict.reasons));
      return;
    }
    this.commit(result.draft, relation.targetId);
    this.announce('graphEditor.edge.undone');
  }

  /**
   * Opens a node's «Desbloqueo» from the relation view: selects it, closes the relation view and
   * the popover, and focuses the panel heading.
   */
  private openRuleOf(ownerId: string): void {
    this.selectedId.set(ownerId);
    this.selectedRelationKey.set(null);
    this.tab.set('rule');
    this.closePicker();
    this.pickerOpen.set(false);
    this.focusAfterRender('#graph-panel-title');
  }

  /** Shows a failed save or removal of a relation under its fields and in the alert region. */
  private failEdge(key: string): void {
    const message = this.i18n.t(key);
    this.edgeError.set(message);
    this.liveAlert.set(message);
  }

  /**
   * Focuses the first element inside the page that matches `selector` once the next render has
   * run, so an element that is about to appear exists; when none matches, focus does not move.
   */
  private focusAfterRender(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Leaving with unsaved rule drafts: the shared unsaved-changes guard asks this page.
  // ---------------------------------------------------------------------------------------------

  /** Opens the leave confirmation («Descartar y salir» or «Seguir editando»). */
  readonly confirmLeave = signal(false);
  /** The answer the router waits for, shared by repeated guard calls while the modal is open. */
  private leaveDecision?: Promise<boolean>;
  /** Settles `leaveDecision` from the modal. */
  private leaveResolver?: (leave: boolean) => void;

  /** The modal's text, with the names of every node that has a rule draft. */
  readonly leaveMessage = computed(() =>
    this.i18n.t('graphEditor.leave.message', { names: this.dirtyNames().join(', ') }),
  );

  /**
   * Asked by `unsavedChangesGuard` on any navigation away. Leaving keeps nothing: with drafts, the
   * teacher discards them or stays. Saving from here is not offered, since each owner's rule is
   * saved and confirmed on its own. Without rule drafts it answers `true` at once; unsaved
   * «Datos» changes are not guarded.
   */
  canLeave(): boolean | Promise<boolean> {
    if (this.drafts().size === 0) return true;
    this.confirmLeave.set(true);
    this.leaveDecision ??= new Promise<boolean>(resolve => {
      this.leaveResolver = resolve;
    });
    return this.leaveDecision;
  }

  /**
   * The leave modal's answer: leaving drops every draft and lets the navigation through; staying
   * keeps them and cancels it. The settled answer is forgotten, so a later navigation asks afresh.
   */
  resolveLeave(leave: boolean): void {
    this.confirmLeave.set(false);
    if (leave) {
      this.drafts.set(new Map());
      this.stashes.set(new Map());
    }
    this.leaveResolver?.(leave);
    this.leaveResolver = undefined;
    this.leaveDecision = undefined;
  }

  // ---------------------------------------------------------------------------------------------
  // Announcements.
  // ---------------------------------------------------------------------------------------------

  /** Polite status region: selection, edits, saves. */
  readonly liveStatus = signal('');
  /** Assertive region: refusals and failures. */
  readonly liveAlert = signal('');

  /** Writes a translated message to the polite region. */
  private announce(key: string, params?: Record<string, string | number>): void {
    this.liveStatus.set(this.i18n.t(key, params));
  }

  /** A policy refusal in words: popover rows, invalid notes and refused relation options. */
  protected reasonText(reasons: readonly PrerequisiteRejection[]): string {
    return describePrerequisiteRejection(reasons, (key, params) => this.i18n.t(key, params));
  }

  /** Translated node type («Desafío práctico»); empty for a node without a type. */
  protected typeLabel(activity: EditorNode): string {
    return activity.type ? this.i18n.t(NODE_TYPE_LABEL[activity.type]) : '';
  }
}
