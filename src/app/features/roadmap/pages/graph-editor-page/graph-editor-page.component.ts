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
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCheckbox,
  GenericConfirmModal,
  GenericIconButton,
  GenericInput,
  GenericPageLoading,
  GenericPopover,
  GenericRadioGroup,
  GenericSearchField,
  GenericSegmented,
  GenericSelect,
  GenericTabs,
  GenericTooltip,
  type GenericRadioOption,
  type GenericSegmentedOption,
  type GenericSelectOption,
  type GenericTabItem,
} from '@2026-p4-fe/ui';

import type { LeaveConfirmable } from '../../../../core/guards/unsaved-changes.guard';
import { I18nPort, TPipe } from '../../../../core/i18n';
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
} from '../../data-access/roadmap/roadmap.models';
import { isEditableActivity, withSubsections } from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import {
  editorGraphEdgesOf,
  editorNodesOf,
  editorUnitsOf,
  editorRelationsOf,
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
  type RequirementDraftNode,
} from '../../domain/requirement-picker';
import { initialGraphOwner } from '../../domain/graph-editor-entry';
import { needsRuleTree, ruleLeaves } from '../../domain/rule-tree';
import { editedNodeWith, hasMandatoryChoice } from '../../ui/entity-editor-dialog/editor-mappers';
import { BIOME_LABEL, NODE_TYPE_LABEL } from '../../ui/labels';
import { isLandmarkType, nodeGlyphOf, regionThemeOf } from '../../domain/region-theme';
import {
  LearningMapCanvasComponent,
  type LearningMapConnection,
  type LearningMapRelation,
  type LearningMapUnit,
} from '../../ui/learning-map-canvas/learning-map-canvas.component';

/** Id of the root group of a rule. */
const ROOT_GROUP = 0;
const ALL_UNITS = 'all';
/** Name limits of the «Datos» tab, after trimming. */
const NAME_MIN = 3;
const NAME_MAX = 80;
/** Rows shown by the requirement search before asking to refine it. */
const PICKER_LIMIT = 30;
/** Requirements listed before «+ N más». */
const REQUIREMENT_ROWS = 3;

type EditorMode = 'select' | 'connect';
type PanelTab = 'data' | 'rule';
type SaveState = 'idle' | 'saving' | 'saved' | 'error';
/** «¿Cómo se desbloquea?»: on its own, or once the requirements are met. */
type UnlockChoice = 'auto' | 'rules';
/** State shown by the inspector's fixed footer. */
type FooterTone = 'clean' | 'dirty' | 'busy' | 'error';

/** A draft that asks for nothing: no requirement and no positive minimum XP. */
/** A draft as a comparable key: the order inside a group does not matter, ids and modes do. */
function draftKey(draft: RequirementDraft): string {
  const node = (operand: RequirementDraftNode): string =>
    operand.kind === 'leaf'
      ? operand.itemId
      : `${operand.op}:${operand.minXpText.trim()}(${operand.operands.map(node).sort().join(',')})`;
  const operands = draft.operands.map(node).sort();
  const xp = Number(draft.minXpText) > 0 ? Number(draft.minXpText) : '';
  return `${operands.length < 2 ? 'AND' : draft.op}:${xp}(${operands.join(',')})`;
}

/** Case- and accent-insensitive text for the requirement search. */
function searchable(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

function isOpenDraft(draft: RequirementDraft | null): boolean {
  return !draft || (draft.operands.length === 0 && !(Number(draft.minXpText) > 0));
}

/** One type a pending relation could take, with its sentence and why it is refused. */
interface RelationOption {
  readonly type: CatalogRelationType;
  readonly label: string;
  readonly sentence: string;
  readonly allowed: boolean;
  readonly reason: string;
}

/** Types offered right at the drop. */
const QUICK_RELATION_TYPES: readonly CatalogRelationType[] = [
  'REQUIRES',
  'RECOMMENDS',
  'RELATED_TO',
];

/** A connection the graph asked for, waiting for its type and confirmation. */
interface PendingConnection {
  readonly from: string;
  readonly to: string;
}

/**
 * Unified teacher graph editor (`teacher/course/:id/graph`): the course's units and nodes on the
 * shared curriculum graph, with a contextual panel for the active node's data and unlock rule.
 *
 * The rule tree is authoritative. Arrows are a projection of saved rules; editing happens on a
 * draft kept per owner, so changing the selected node never discards work. «Guardar regla» sends
 * the draft and only a confirmed response clears it. Candidates come from the shared prerequisite
 * policy (no display-order restriction) and are applied as an all-or-nothing batch to the active
 * group. A `requires` connection drawn on the graph adds a leaf to the target's draft; an
 * informational one is saved with its own command. Invalid saved prerequisites stay visible and
 * removable, and block the save until removed.
 *
 * Kit gaps (documented in docs/roadmap/graph-editor-implementation-status.md): the graph has no
 * unit containers, typed or parallel edges, edge selection, node templates or node-move output,
 * so units, relation types and hidden relations are also listed in an accessible relation list.
 */
@Component({
  selector: 'app-graph-editor-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ErrorStateComponent,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCheckbox,
    GenericConfirmModal,
    GenericIconButton,
    GenericInput,
    GenericPageLoading,
    GenericPopover,
    GenericRadioGroup,
    GenericSearchField,
    GenericSegmented,
    GenericSelect,
    GenericTabs,
    GenericTooltip,
    LearningMapCanvasComponent,
    RouterLink,
    TPipe,
  ],
  templateUrl: './graph-editor-page.component.html',
  styleUrl: './graph-editor-page.component.css',
  host: { '(window:resize)': 'measureWorkspace()' },
})
export class GraphEditorPageComponent implements LeaveConfirmable {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  readonly store = inject(RoadmapStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  /** Course of the parent editor route; the store is opened by it, this keeps a direct link working. */
  readonly courseCohortId = toSignal(
    (this.route.parent ?? this.route).paramMap.pipe(map(params => params.get('id') ?? '')),
    { initialValue: (this.route.parent ?? this.route).snapshot.paramMap.get('id') ?? '' },
  );

  constructor() {
    effect(() => {
      const course = this.courseCohortId();
      if (course) untracked(() => this.store.ensureOpen(course));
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

  private readonly workspace = viewChild<ElementRef<HTMLElement>>('workspace');

  /** Height from the workspace's top to the bottom of the window, so the page never scrolls. */
  readonly workspaceHeight = signal<number | null>(null);

  /**
   * The inspector opens on its own while the teacher has not closed it; once closed by hand it
   * stays closed (selection does not reopen it) until the teacher opens it again.
   */
  private readonly inspectorManuallyClosed = signal(false);
  readonly inspectorOpen = computed(() => !this.inspectorManuallyClosed());

  measureWorkspace(): void {
    const element = this.workspace()?.nativeElement;
    if (!element) return;
    // Narrow screens stack the inspector under the map: the page scrolls normally there.
    if (window.innerWidth <= 780) {
      this.workspaceHeight.set(null);
      return;
    }
    const top = element.getBoundingClientRect().top + window.scrollY;
    this.workspaceHeight.set(Math.max(420, Math.floor(window.innerHeight - top - 12)));
  }

  toggleInspector(): void {
    this.inspectorManuallyClosed.set(this.inspectorOpen());
    this.focusAfterRender(this.inspectorOpen() ? '.inspector-close' : '.inspector-open');
  }

  // ---------------------------------------------------------------------------------------------
  // Toolbar: presentation state only, never domain state.
  // ---------------------------------------------------------------------------------------------

  readonly mode = signal<EditorMode>('select');
  readonly relationFilter = signal<EditorRelationFilter>('all');
  readonly showHidden = signal(true);

  readonly modeOptions = computed<GenericSegmentedOption[]>(() => [
    { value: 'select', label: this.i18n.t('graphEditor.mode.select') },
    { value: 'connect', label: this.i18n.t('graphEditor.mode.connect') },
  ]);

  readonly filterOptions = computed<GenericSelectOption[]>(() => [
    { value: 'all', label: this.i18n.t('graphEditor.filter.all') },
    { value: 'requires', label: this.i18n.t('graphEditor.filter.requires') },
    { value: 'info', label: this.i18n.t('graphEditor.filter.info') },
  ]);

  readonly relationTypeOptions = computed<GenericSelectOption[]>(() =>
    CREATEABLE_RELATION_TYPES.map(type => ({
      value: type,
      label: this.i18n.t(
        type === 'REQUIRES' ? 'graphEditor.pending.requiresType' : CATALOG_RELATION_LABEL_KEY[type],
      ),
    })),
  );

  setMode(value: string): void {
    const next: EditorMode = value === 'connect' ? 'connect' : 'select';
    this.mode.set(next);
    if (next === 'select') this.cancelPending(false);
    this.announce(
      next === 'connect' ? 'graphEditor.announce.connectOn' : 'graphEditor.announce.connectOff',
    );
  }

  setFilter(value: string): void {
    if (value === 'all' || value === 'requires' || value === 'info') this.relationFilter.set(value);
  }

  // ---------------------------------------------------------------------------------------------
  // Graph projection.
  // ---------------------------------------------------------------------------------------------

  readonly nodes = computed<EditorNode[]>(() => editorNodesOf(this.store.sections()));

  private readonly nodesById = computed(() => new Map(this.nodes().map(node => [node.id, node])));

  private readonly activities = computed(
    () =>
      new Map(
        withSubsections(this.store.sections())
          .flatMap(section => section.activities)
          .map(activity => [activity.id, activity]),
      ),
  );

  readonly relations = computed<EditorRelation[]>(() =>
    editorRelationsOf(
      this.store.sections(),
      this.store.connections(),
      this.store.roadmap()?.relations ?? [],
    ),
  );

  readonly shownRelations = computed(() =>
    visibleEditorRelations(this.relations(), this.relationFilter(), this.showHidden()),
  );

  /** Directed pairs of the shown relations, one per pair (parallel ones collapse here). */
  readonly graphEdges = computed(() => editorGraphEdgesOf(this.shownRelations()));

  /** Bands of the canvas: every unit, empty ones too, with each card's rule in words. */
  readonly canvasUnits = computed<LearningMapUnit[]>(() => {
    const byId = this.nodesById();
    const drafts = this.drafts();
    return editorUnitsOf(this.store.sections()).map(unit => ({
      id: unit.id,
      name: unit.name,
      ...regionThemeOf(unit.biome),
      nodes: unit.nodeIds.flatMap(id => {
        const node = byId.get(id);
        if (!node) return [];
        const draft = drafts.get(id) ?? this.savedDraftOf(id);
        return [
          {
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
          },
        ];
      }),
    }));
  });

  /** Unit rules between regions: they order the regions on the map. */
  readonly regionLinks = computed(() =>
    withSubsections(this.store.sections()).flatMap(section =>
      (section.rule ? ruleLeaves(section.rule) : (section.prerequisiteSectionIds ?? [])).map(
        prerequisite => ({ source: prerequisite, target: section.id }),
      ),
    ),
  );

  /** Relations as the canvas draws them: line style, direction and translated label. */
  readonly canvasRelations = computed<LearningMapRelation[]>(() =>
    this.shownRelations().map(relation => {
      const own = relation.label?.trim() ? relation.label : '';
      const label = own || this.i18n.t(CATALOG_RELATION_LABEL_KEY[relation.type]);
      return {
        key: relation.key,
        sourceId: relation.sourceId,
        targetId: relation.targetId,
        kind: relation.kind,
        lineStyle: RELATION_LINE_STYLE[relation.type],
        directed: relation.type !== 'RELATED_TO',
        label: relation.visible
          ? label
          : this.i18n.t('graphEditor.relations.hidden', { text: label }),
        sentence: this.relationText(relation),
        hidden: !relation.visible,
      };
    }),
  );

  /** Relations of the active node, listed in its inspector: the keyboard way to every arrow. */
  readonly ownerRelationRows = computed(() => {
    const id = this.selectedId();
    return id
      ? this.relationRows().filter(
          row => row.relation.sourceId === id || row.relation.targetId === id,
        )
      : [];
  });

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
    return this.ownerRelationRows()
      .filter(row => row.relation.sourceId === id && row.relation.targetId !== id)
      .map(row => this.connectionRow(row.relation, row.relation.targetId, row.text));
  });

  /** A compact row: the other node and the type; the full sentence stays for screen readers. */
  private connectionRow(
    relation: EditorRelation,
    otherId: string,
    text: string,
  ): { relation: EditorRelation; name: string; type: string; text: string } {
    const own = relation.label?.trim() ? relation.label : '';
    return {
      relation,
      name: this.nameOf(otherId),
      type: own || this.i18n.t(CATALOG_RELATION_LABEL_KEY[relation.type]),
      text,
    };
  }

  /** Region shown in the inspector after its name is pressed on the map. */
  readonly selectedUnitId = signal<string | null>(null);

  readonly selectedUnit = computed(() => {
    const id = this.selectedUnitId();
    const units = editorUnitsOf(this.store.sections());
    const index = units.findIndex(unit => unit.id === id);
    if (index < 0) return null;
    const unit = units[index];
    const theme = regionThemeOf(unit.biome);
    return {
      id: unit.id,
      name: unit.name,
      icon: theme.icon,
      biome: unit.biome ? this.i18n.t(BIOME_LABEL[unit.biome].label) : '',
      order: index + 1,
      nodeCount: unit.nodeIds.length,
    };
  });

  onSelectUnit(unitId: string): void {
    this.closeEdgeEditor(false);
    this.selectedUnitId.set(this.selectedUnitId() === unitId ? null : unitId);
  }

  /** An arrow clicked on the map opens the same relation inspector as the list. */
  onCanvasRelation(key: string): void {
    const relation = this.relations().find(candidate => candidate.key === key);
    if (!relation) return;
    this.selectedUnitId.set(null);
    if (!this.isSelectedRelation(relation)) this.selectRelation(relation);
  }

  /** «+ Agregar primer nodo»: nodes are created in the course map, which owns that wizard. */
  onAddNode(): void {
    void this.router.navigate(['/roadmap/teacher/course', this.courseCohortId(), 'map']);
  }

  /** The relation list: the accessible, typed alternative to the arrows. */
  readonly relationRows = computed(() =>
    this.shownRelations().map(relation => ({
      relation,
      text: this.relationText(relation),
    })),
  );

  /** «Entrega final requiere Introducción»; symmetric relations never read as a direction. */
  private relationText(relation: EditorRelation): string {
    const source = this.nameOf(relation.sourceId);
    const target = this.nameOf(relation.targetId);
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

  private nameOf(id: string): string {
    return this.nodesById().get(id)?.name ?? this.activities().get(id)?.name ?? id;
  }

  // ---------------------------------------------------------------------------------------------
  // Active owner and per-owner drafts.
  // ---------------------------------------------------------------------------------------------

  /** Graph selection, which is also the panel's owner. Starts on the first node with a rule. */
  /** Node an entry point asked for, e.g. the course map's «Editar en el mapa de aprendizaje». */
  private readonly requestedNode = toSignal(
    this.route.queryParamMap.pipe(map(params => params.get('node'))),
    { initialValue: this.route.snapshot.queryParamMap.get('node') },
  );

  readonly selectedId = linkedSignal<EditorNode[], string | null>({
    source: this.nodes,
    computation: (nodes, previous) => {
      const kept = previous?.value;
      if (kept && nodes.some(node => node.id === kept)) return kept;
      // An entry point may ask for a node (`?node=`); otherwise the first node with a rule.
      return initialGraphOwner(nodes, this.requestedNode(), () => {
        const withRule = nodes.find(node => {
          const activity = this.activities().get(node.id);
          return activity
            ? ruleLeaves(savedNodeRuleOf(activity, this.store.connections())).length > 0
            : false;
        });
        return withRule?.id ?? nodes[0]?.id ?? null;
      });
    },
  });

  readonly owner = computed<EditorNode | null>(() => {
    const id = this.selectedId();
    return id ? (this.nodesById().get(id) ?? null) : null;
  });

  private readonly ownerActivity = computed<Activity | null>(() => {
    const id = this.selectedId();
    return id ? (this.activities().get(id) ?? null) : null;
  });

  // ---------------------------------------------------------------------------------------------
  // «Datos» tab: name and mandatory, saved with the store's node edit (the entity editor's PUT).
  // ---------------------------------------------------------------------------------------------

  /** Saved values of the owner: typed values reset only when the owner or what is saved changes. */
  private readonly savedDataKey = computed(() => {
    const owner = this.owner();
    return owner ? `${owner.id}|${owner.mandatory}|${owner.name}` : '';
  });

  readonly dataName = linkedSignal({
    source: this.savedDataKey,
    computation: () => untracked(() => this.owner()?.name ?? ''),
  });

  readonly dataMandatory = linkedSignal({
    source: this.savedDataKey,
    computation: () => untracked(() => this.owner()?.mandatory ?? true),
  });

  /** The name error shows once a save was tried, and then follows the typing. */
  readonly dataTouched = linkedSignal({ source: this.selectedId, computation: () => false });
  readonly dataSaving = signal(false);
  readonly dataError = linkedSignal({ source: this.selectedId, computation: () => '' });

  readonly nameMax = NAME_MAX;

  /** Only a reading or a challenge has a mandatory choice; other types keep what is saved. */
  readonly mandatoryEditable = computed(() => {
    const type = this.owner()?.type;
    return !!type && hasMandatoryChoice(type);
  });

  private readonly nameProblem = computed(() => {
    const length = this.dataName().trim().length;
    if (length < NAME_MIN) return this.i18n.t('graphEditor.data.nameTooShort', { n: NAME_MIN });
    if (length > NAME_MAX) return this.i18n.t('graphEditor.data.nameTooLong', { n: NAME_MAX });
    return '';
  });

  readonly nameError = computed(() => (this.dataTouched() ? this.nameProblem() : ''));

  readonly dataDirty = computed(() => {
    const owner = this.owner();
    if (!owner) return false;
    return this.dataName().trim() !== owner.name || this.dataMandatory() !== owner.mandatory;
  });

  /**
   * «Guardar datos». Changing mandatory changes which nodes can be prerequisites: the store
   * reloads on success and every candidate and verdict of this page is derived from it again.
   * A failure keeps what the teacher typed.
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
    const isMandatory = this.mandatoryEditable() ? this.dataMandatory() : activity.isMandatory;
    this.dataSaving.set(true);
    this.dataError.set('');
    this.store.editActivity(
      owner.unitId,
      owner.id,
      editedNodeWith(activity, { name, isMandatory }),
      () => {
        this.dataSaving.set(false);
        this.announce('graphEditor.announce.dataSaved', { name });
      },
      () => {
        this.dataSaving.set(false);
        const message = this.i18n.t('graphEditor.data.saveFailed');
        this.dataError.set(message);
        this.liveAlert.set(message);
      },
    );
  }

  /** The unit's own rule is edited in the requirements picker, which returns here. */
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

  readonly unitRulesLink = computed(
    () => `/roadmap/teacher/course/${this.courseCohortId()}/requirements`,
  );

  /** Puts back what is saved in the «Datos» tab. */
  discardData(): void {
    const owner = this.owner();
    if (!owner) return;
    this.dataName.set(owner.name);
    this.dataMandatory.set(owner.mandatory);
    this.dataTouched.set(false);
    this.dataError.set('');
    this.announce('graphEditor.announce.discarded');
  }

  readonly tab = signal<PanelTab>('rule');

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

  readonly footerDirty = computed(() => (this.tab() === 'data' ? this.dataDirty() : this.dirty()));

  readonly footerBusy = computed(() =>
    this.tab() === 'data' ? this.dataSaving() : this.saveState() === 'saving',
  );

  readonly footerStatus = computed<{ tone: FooterTone; text: string }>(() => {
    const busy = this.footerBusy();
    const ruleError = this.saveState() === 'error' ? this.saveError() : '';
    const error = this.tab() === 'data' ? this.dataError() : ruleError;
    if (busy) return { tone: 'busy', text: this.i18n.t('graphEditor.footer.saving') };
    if (error) return { tone: 'error', text: error };
    return this.footerDirty()
      ? { tone: 'dirty', text: this.i18n.t('graphEditor.footer.unsaved') }
      : { tone: 'clean', text: this.i18n.t('graphEditor.footer.saved') };
  });

  saveCurrent(): void {
    if (this.tab() === 'data') this.saveData();
    else this.save();
  }

  discardCurrent(): void {
    if (this.tab() === 'data') this.discardData();
    else this.discard();
  }

  setTab(id: string): void {
    this.tab.set(id === 'data' ? 'data' : 'rule');
  }

  /** Unsaved drafts by owner id: switching nodes keeps each one until saved or discarded. */
  readonly drafts = signal<ReadonlyMap<string, RequirementDraft>>(new Map());
  readonly saveState = signal<SaveState>('idle');
  readonly saveError = signal('');
  /** Owner whose save is in flight; a second save waits for it. */
  private readonly savingOwner = signal<string | null>(null);

  /** Shared policy of the whole roadmap, for any owner (graph connections included). */
  private readonly policy = computed(() =>
    prerequisitePolicy(this.store.sections(), this.store.connections()),
  );

  readonly canvas = computed(() => {
    const id = this.selectedId();
    return id
      ? requirementCanvasOf(this.store.sections(), 'node', id, this.store.connections())
      : null;
  });

  private readonly verdictOf = computed(() => {
    const canvas = this.canvas();
    return canvas
      ? canvasVerdictOf(canvas, 'node')
      : (): PrerequisiteVerdict => ({ allowed: false, reasons: ['missing'] });
  });

  private savedDraftOf(ownerId: string): RequirementDraft | null {
    const activity = this.activities().get(ownerId);
    if (!activity) return null;
    return draftFromRule(savedNodeRuleOf(activity, this.store.connections()), new Set()).draft;
  }

  readonly draft = computed<RequirementDraft | null>(() => {
    const id = this.selectedId();
    if (!id) return null;
    return this.drafts().get(id) ?? this.savedDraftOf(id);
  });

  readonly dirty = computed(() => {
    const id = this.selectedId();
    return !!id && this.drafts().has(id);
  });

  readonly dirtyNames = computed(() => [...this.drafts().keys()].map(id => this.nameOf(id)));

  /** Group that receives candidates and new subgroups; resets to the root with the owner. */
  readonly activeGroup = linkedSignal({ source: this.selectedId, computation: () => ROOT_GROUP });

  readonly invalidLeafIds = computed(() => {
    const draft = this.draft();
    return draft ? invalidDraftLeafIds(draft, this.verdictOf()) : [];
  });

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

  private readonly summaryWords = computed(() => ({
    and: this.i18n.t('rulesWizard.group.and'),
    or: this.i18n.t('rulesWizard.group.or'),
    xp: (minXp: number): string => this.i18n.t('graphEditor.rule.xpAtLeast', { xp: minXp }),
  }));

  readonly summary = computed(() => {
    const draft = this.draft();
    if (!draft) return '';
    return requirementSummary(draft, id => this.nameOf(id), this.summaryWords());
  });

  readonly invalidXpGroup = linkedSignal({ source: this.selectedId, computation: () => -1 });

  // ---------------------------------------------------------------------------------------------
  // «Desbloqueo» tab: automatic, or with requirements, shown step by step.
  // ---------------------------------------------------------------------------------------------

  /** What the teacher picked while the draft asks for nothing; resets with the owner. */
  private readonly unlockIntent = linkedSignal<string | null, UnlockChoice>({
    source: this.selectedId,
    computation: () => 'auto',
  });

  /** A draft with requirements always reads «Con requisitos». */
  readonly unlockChoice = computed<UnlockChoice>(() =>
    isOpenDraft(this.draft()) ? this.unlockIntent() : 'rules',
  );

  /** The requirements set aside by «Automáticamente», back if the teacher changes their mind. */
  private readonly stashedDraft = linkedSignal<
    string | null,
    { readonly draft: RequirementDraft; readonly drafted: boolean } | null
  >({ source: this.selectedId, computation: () => null });

  readonly unlockOptions = computed<GenericRadioOption[]>(() => [
    { value: 'auto', label: this.i18n.t('graphEditor.unlock.auto') },
    { value: 'rules', label: this.i18n.t('graphEditor.unlock.rules') },
  ]);

  readonly matchOptions = computed<GenericSegmentedOption[]>(() => [
    { value: 'AND', label: this.i18n.t('graphEditor.unlock.all') },
    { value: 'OR', label: this.i18n.t('graphEditor.unlock.any') },
  ]);

  /** Groups of the draft for «Grupo de requisitos», shown only once there is more than one. */
  readonly groupOptions = computed<GenericSelectOption[]>(() =>
    this.groupViews().map(group => ({ value: String(group.id), label: this.groupTitle(group.id) })),
  );

  /** The group being edited: its mode, minimum XP, requirements and subgroups. */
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

  /** «XP mínimo»: its help shows only while the field has focus. */
  readonly xpFocused = signal(false);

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
      count > 1
        ? this.i18n.t(draft.op === 'OR' ? 'graphEditor.unlock.any' : 'graphEditor.unlock.all')
        : '',
      xp > 0 ? this.i18n.t('graphEditor.rule.xpAtLeast', { xp }) : '',
    ].filter(Boolean);
    return { locked: true, text: parts.join(' · '), full: this.summary() };
  });

  /**
   * «Automáticamente» empties the draft (an unsaved change, discardable) and keeps what it had;
   * «Con requisitos» brings it back.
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
      if (isOpenDraft(draft)) return;
      this.stashedDraft.set({ draft, drafted: this.drafts().has(id) });
      this.commit({ op: 'AND', minXpText: '', operands: [] });
      this.activeGroup.set(ROOT_GROUP);
      return;
    }
    const stash = this.stashedDraft();
    this.stashedDraft.set(null);
    if (!stash) return;
    if (stash.drafted) this.commit(stash.draft);
    else this.dropDraft(id);
  }

  setMatch(value: string): void {
    this.setOp(this.activeGroupView()?.id ?? ROOT_GROUP, value);
  }

  setActiveGroupValue(value: string): void {
    const id = Number(value);
    if (Number.isInteger(id)) this.setActiveGroup(id);
  }

  groupTitle(groupId: number): string {
    return groupId === ROOT_GROUP
      ? this.i18n.t('graphEditor.rule.root')
      : this.i18n.t('graphEditor.rule.subgroup', { n: groupId });
  }

  onSelectNode(node: { readonly id: string }): void {
    if (this.mode() === 'connect') return;
    this.selectedUnitId.set(null);
    this.selectedId.set(node.id);
    this.closeEdgeEditor(false);
    this.closePicker();
    this.saveState.set('idle');
    const owner = this.nodesById().get(node.id);
    if (owner) {
      this.announce('graphEditor.announce.selected', {
        name: owner.name,
        unit: owner.unitName,
        rule: this.summary() || this.i18n.t('requirementsPicker.summaryEmpty'),
      });
    }
  }

  setActiveGroup(groupId: number): void {
    this.activeGroup.set(groupId);
    this.announce('requirementsPicker.announce.activeGroup', { group: this.groupTitle(groupId) });
  }

  setOp(groupId: number, value: string): void {
    const op: PrerequisiteMode = value === 'OR' ? 'OR' : 'AND';
    this.edit(draft => setDraftOp(draft, groupId, op));
  }

  setXp(groupId: number, text: string): void {
    this.invalidXpGroup.set(-1);
    this.edit(draft => setDraftMinXp(draft, groupId, text));
  }

  removeLeaf(id: string): void {
    this.edit(draft => removeDraftLeaf(draft, id));
    this.announce('graphEditor.announce.leafRemoved', { name: this.nameOf(id) });
  }

  removeGroup(groupId: number): void {
    this.edit(draft => dissolveDraftGroup(draft, groupId));
    this.announce('requirementsPicker.announce.groupRemoved', { n: groupId });
  }

  /** «Crear grupo»: an empty OR group inside the active one, which becomes active. */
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

  /** Throws the owner's draft away; the saved rule shows again. */
  discard(): void {
    const id = this.selectedId();
    if (!id) return;
    this.dropDraft(id);
    this.unlockIntent.set('auto');
    this.stashedDraft.set(null);
    this.closePicker();
    this.announce('graphEditor.announce.discarded');
  }

  private dropDraft(ownerId: string): void {
    const next = new Map(this.drafts());
    next.delete(ownerId);
    this.drafts.set(next);
    if (ownerId === this.selectedId()) this.activeGroup.set(ROOT_GROUP);
    this.saveState.set('idle');
  }

  /**
   * «Guardar»: revalidates every leaf and minimum XP, then sends the draft with the store's rule
   * endpoint. The draft is cleared only when the service confirms; a failure keeps it.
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
    const canvas = this.canvas();
    const order = new Map(
      canvas ? requirementItemsOf(canvas).map(item => [item.id, item.index]) : [],
    );
    const rule = draftToRule(draft, itemId => order.get(itemId) ?? 0);
    const choice = {
      mode: rule.op,
      prerequisiteIds: ruleLeaves(rule),
      ...(needsRuleTree(rule) ? { rule } : {}),
    };
    this.savingOwner.set(id);
    this.saveState.set('saving');
    this.saveError.set('');
    this.store.saveRules(
      id,
      choice,
      () => {
        this.savingOwner.set(null);
        const next = new Map(this.drafts());
        next.delete(id);
        this.drafts.set(next);
        this.saveState.set('saved');
        this.announce('graphEditor.announce.saved', { name: this.nameOf(id) });
      },
      () => {
        this.savingOwner.set(null);
        this.failSave(this.i18n.t('graphEditor.status.saveFailed'));
      },
    );
  }

  private failSave(message: string): void {
    this.saveState.set('error');
    this.saveError.set(message);
    this.liveAlert.set(message);
  }

  /** Applies a change to the active owner's draft. */
  private edit(change: (draft: RequirementDraft) => RequirementDraft): void {
    const draft = this.draft();
    if (!draft) return;
    // Editing requirements keeps «Con requisitos» even when the last one is removed.
    this.unlockIntent.set('rules');
    this.commit(change(draft));
  }

  /** Writes a draft; one that equals the saved rule again is dropped, so nothing reads as unsaved. */
  private commit(draft: RequirementDraft, ownerId = this.selectedId()): void {
    if (!ownerId) return;
    const next = new Map(this.drafts());
    const saved = this.savedDraftOf(ownerId);
    if (saved && draftKey(saved) === draftKey(draft)) next.delete(ownerId);
    else next.set(ownerId, draft);
    this.drafts.set(next);
    if (ownerId === this.selectedId() && !isOpenDraft(draft)) this.stashedDraft.set(null);
    if (ownerId === this.selectedId() && !draftHasGroup(draft, this.activeGroup())) {
      this.activeGroup.set(ROOT_GROUP);
    }
    if (this.saveState() !== 'saving') this.saveState.set('idle');
  }

  // ---------------------------------------------------------------------------------------------
  // «Agregar requisito»: a popover that searches first and filters by unit, never every unit open.
  // ---------------------------------------------------------------------------------------------

  readonly pickerOpen = signal(false);
  readonly unitFilter = linkedSignal({ source: this.selectedId, computation: () => ALL_UNITS });
  readonly pickerQuery = linkedSignal({ source: this.selectedId, computation: () => '' });

  readonly leafIds = computed(() => {
    const draft = this.draft();
    return draft ? draftLeafIds(draft) : [];
  });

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
    const rank = (row: { allowed: boolean; added: boolean }): number =>
      row.allowed ? 0 : row.added ? 1 : 2;
    return rows.sort((a, b) => rank(a) - rank(b));
  });

  /** A short list: the teacher refines the search instead of scrolling hundreds of rows. */
  readonly pickerResults = computed(() => this.pickerMatches().slice(0, PICKER_LIMIT));
  readonly pickerTotal = computed(() => this.pickerMatches().length);

  setPickerOpen(open: boolean): void {
    this.pickerOpen.set(open);
  }

  setUnitFilter(value: string): void {
    this.unitFilter.set(value);
  }

  /** One click adds the node to the active group; the popover stays open to add more. */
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

  /** «Crear grupo» at the foot of the popover: an empty subgroup that becomes active. */
  createGroup(): void {
    this.pickerOpen.set(false);
    this.unlockIntent.set('rules');
    this.addSubgroup();
  }

  closePicker(): void {
    this.pickerOpen.set(false);
  }

  /** The rule's requirements, capped at a few rows until «+ N más». */
  readonly showAllRequirements = linkedSignal({
    source: this.selectedId,
    computation: () => false,
  });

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

  readonly visibleRequirementRows = computed(() =>
    this.showAllRequirements()
      ? this.requirementRows()
      : this.requirementRows().slice(0, REQUIREMENT_ROWS),
  );

  readonly hiddenRequirementCount = computed(
    () => this.requirementRows().length - this.visibleRequirementRows().length,
  );

  // ---------------------------------------------------------------------------------------------
  // Connect mode: the graph proposes source → target; the bar picks the type and confirms.
  // ---------------------------------------------------------------------------------------------

  readonly pending = signal<PendingConnection | null>(null);
  readonly pendingType = signal<CatalogRelationType>('REQUIRES');
  readonly pendingError = signal('');
  readonly pendingBusy = signal(false);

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

  /** Both ends of the pending relation being configured in the inspector. */
  readonly pendingEnds = computed(() => {
    const pending = this.pending();
    return pending && this.pendingInInspector()
      ? { source: this.nameOf(pending.from), target: this.nameOf(pending.to) }
      : null;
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

  /** Drag feedback for the map: a target is valid when at least one type is possible. */
  readonly isConnectable = (from: string, to: string): boolean =>
    from !== to && this.optionsFor(from, to).some(option => option.allowed);

  readonly pendingOptions = computed(() => {
    const pending = this.pending();
    return pending ? this.optionsFor(pending.from, pending.to) : [];
  });

  /** The three common types offered right at the drop; the rest live under «Más opciones…». */
  readonly quickOptions = computed(() =>
    this.pendingOptions().filter(option => QUICK_RELATION_TYPES.includes(option.type)),
  );

  readonly pendingTypeOptions = computed<GenericSelectOption[]>(() =>
    this.pendingOptions().map(option => ({
      value: option.type,
      label: option.label,
      disabled: !option.allowed,
    })),
  );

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

  onConnect(edge: LearningMapConnection): void {
    this.pending.set({ from: edge.from, to: edge.to });
    this.pendingError.set('');
    this.pendingInInspector.set(false);
    const width = edge.viewportWidth ?? 0;
    const height = edge.viewportHeight ?? 0;
    // Near the drop, but always fully inside the map.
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

  openPendingInInspector(): void {
    this.pendingInInspector.set(true);
    this.inspectorManuallyClosed.set(false);
    this.focusAfterRender('#graph-panel-title');
  }

  setPendingType(value: string): void {
    if (isCatalogRelationType(value)) this.pendingType.set(value);
    this.pendingError.set('');
  }

  /**
   * «Agregar relación». A `requires` adds the source to the target's draft root (the teacher saves
   * it with «Guardar regla»); the other types are saved as their own relation. A refusal keeps the
   * bar open with the reason and adds nothing.
   */
  confirmPending(): void {
    const pending = this.pending();
    if (!pending || this.pendingBusy()) return;
    const type = this.pendingType();
    if (type === 'REQUIRES') {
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
    this.pendingBusy.set(true);
    this.store.addRelation(
      pending.from,
      pending.to,
      type,
      () => {
        this.pendingBusy.set(false);
        this.pending.set(null);
        this.announce('courseMap.connected');
      },
      () => {
        this.pendingBusy.set(false);
        this.rejectPending(this.i18n.t('courseMap.cannotConnect'));
      },
    );
  }

  /** «Cancelar» (and leaving connect mode): drops the whole intent, nothing is created. */
  cancelPending(announce = true): void {
    if (!this.pending()) return;
    this.pending.set(null);
    this.pendingAnchor.set(null);
    this.pendingInInspector.set(false);
    this.pendingError.set('');
    if (announce) this.announce('graphEditor.announce.pendingCancelled');
  }

  private rejectPending(message: string): void {
    this.pendingError.set(message);
    this.liveAlert.set(message);
  }

  // ---------------------------------------------------------------------------------------------
  // Edge editor: a row of the relation list opens it in the panel, in place of the node's tabs.
  // ---------------------------------------------------------------------------------------------

  readonly selectedRelationKey = signal<string | null>(null);

  /** The selected relation as currently saved; it closes by itself once the relation is gone. */
  readonly selectedRelation = computed<EditorRelation | null>(() => {
    const key = this.selectedRelationKey();
    return key ? (this.relations().find(relation => relation.key === key) ?? null) : null;
  });

  readonly selectedRelationText = computed(() => {
    const relation = this.selectedRelation();
    return relation ? this.relationText(relation) : '';
  });

  /** The relation as two ends and a verb: a requirement reads «dependent ↓ Requiere prerequisite». */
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

  readonly edgeLabel = linkedSignal({
    source: this.savedEdgeKey,
    computation: () => untracked(() => this.selectedRelation()?.label ?? ''),
  });

  readonly edgeVisible = linkedSignal({
    source: this.savedEdgeKey,
    computation: () => untracked(() => this.selectedRelation()?.visible ?? true),
  });

  readonly edgeSaving = signal(false);
  readonly edgeError = linkedSignal({ source: this.selectedRelationKey, computation: () => '' });
  readonly confirmRemoveRelation = signal(false);

  readonly edgeDirty = computed(() => {
    const relation = this.selectedRelation();
    if (!relation) return false;
    return (
      this.edgeLabel().trim() !== (relation.label?.trim() ?? '') ||
      this.edgeVisible() !== relation.visible
    );
  });

  /** Whether the prerequisite of a selected REQUIRES relation is still in its target's draft. */
  readonly requiresInDraft = computed(() => {
    const relation = this.selectedRelation();
    if (relation?.kind !== 'requires') return false;
    const draft = this.drafts().get(relation.targetId) ?? this.savedDraftOf(relation.targetId);
    return !!draft && draftLeafIds(draft).includes(relation.sourceId);
  });

  readonly requiresTargetName = computed(() => {
    const relation = this.selectedRelation();
    return relation ? this.nameOf(relation.targetId) : '';
  });

  readonly requiresSourceName = computed(() => {
    const relation = this.selectedRelation();
    return relation ? this.nameOf(relation.sourceId) : '';
  });

  isSelectedRelation(relation: EditorRelation): boolean {
    return this.selectedRelationKey() === relation.key;
  }

  /** A second press on the selected row closes the editor, as the pressed state says. */
  selectRelation(relation: EditorRelation): void {
    if (this.isSelectedRelation(relation)) {
      this.closeEdgeEditor(true);
      return;
    }
    this.selectedRelationKey.set(relation.key);
    this.edgeSaving.set(false);
    this.confirmRemoveRelation.set(false);
    this.announce('graphEditor.edge.opened', { text: this.relationText(relation) });
  }

  /** Escape and «Cerrar»: back to the node's tabs; `returnFocus` puts focus on the row again. */
  closeEdgeEditor(returnFocus: boolean): void {
    const key = this.selectedRelationKey();
    if (!key) return;
    this.selectedRelationKey.set(null);
    this.confirmRemoveRelation.set(false);
    if (returnFocus) this.focusAfterRender(`[data-relation-key="${CSS.escape(key)}"]`);
  }

  onEdgeEditorKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || this.confirmRemoveRelation()) return;
    event.preventDefault();
    this.closeEdgeEditor(true);
  }

  /** «Guardar» of an informational relation: its own label (blank falls back to the type) and visibility. */
  saveRelation(): void {
    const relation = this.selectedRelation();
    if (relation?.kind !== 'info' || !relation.relationId || this.edgeSaving()) return;
    const label = this.edgeLabel().trim();
    this.edgeSaving.set(true);
    this.edgeError.set('');
    this.store.updateRelation(
      relation.relationId,
      { label: label || null, visible: this.edgeVisible() },
      () => {
        this.edgeSaving.set(false);
        this.announce('graphEditor.edge.saved');
      },
      () => {
        this.edgeSaving.set(false);
        this.failEdge('graphEditor.edge.saveFailed');
      },
    );
  }

  requestRemoveRelation(): void {
    if (this.selectedRelation()?.kind === 'info') this.confirmRemoveRelation.set(true);
  }

  /** Removes exactly that informational relation, never every connection between the pair. */
  removeRelation(): void {
    this.confirmRemoveRelation.set(false);
    const relation = this.selectedRelation();
    if (relation?.kind !== 'info' || !relation.relationId || this.edgeSaving()) return;
    const text = this.relationText(relation);
    this.edgeSaving.set(true);
    this.edgeError.set('');
    this.store.removeRelation(
      relation.relationId,
      () => {
        this.edgeSaving.set(false);
        this.selectedRelationKey.set(null);
        this.announce('graphEditor.edge.removed', { text });
        this.focusAfterRender('#graph-relations-heading');
      },
      () => {
        this.edgeSaving.set(false);
        this.failEdge('graphEditor.edge.removeFailed');
      },
    );
  }

  /** «Editar regla completa»: the target owns the prerequisite, so its rule tab opens. */
  editRequiresRule(): void {
    const relation = this.selectedRelation();
    if (relation?.kind !== 'requires') return;
    this.openRuleOf(relation.targetId);
  }

  /**
   * «Quitar del borrador»: takes the prerequisite out of the target's draft only. Nothing is saved
   * here; the teacher confirms it with «Guardar regla» on the target's rule, which opens.
   */
  removeRequiresFromDraft(): void {
    const relation = this.selectedRelation();
    if (relation?.kind !== 'requires') return;
    const draft = this.drafts().get(relation.targetId) ?? this.savedDraftOf(relation.targetId);
    if (!draft || !draftLeafIds(draft).includes(relation.sourceId)) return;
    this.beforeRemoval.set({ key: relation.key, draft });
    this.commit(removeDraftLeaf(draft, relation.sourceId), relation.targetId);
    this.announce('graphEditor.edge.pendingTitle');
  }

  /** The rule's draft right before «Eliminar relación», so «Deshacer» puts it back exactly. */
  private readonly beforeRemoval = signal<{ key: string; draft: RequirementDraft } | null>(null);

  /** «Deshacer»: the prerequisite goes back into its rule's draft, so nothing is removed. */
  undoRemoveRequires(): void {
    const relation = this.selectedRelation();
    if (relation?.kind !== 'requires') return;
    const draft = this.drafts().get(relation.targetId) ?? this.savedDraftOf(relation.targetId);
    if (!draft || draftLeafIds(draft).includes(relation.sourceId)) return;
    const before = this.beforeRemoval();
    this.beforeRemoval.set(null);
    if (before?.key === relation.key) {
      this.commit(before.draft, relation.targetId);
      this.announce('graphEditor.edge.undone');
      return;
    }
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

  private openRuleOf(ownerId: string): void {
    this.selectedId.set(ownerId);
    this.selectedRelationKey.set(null);
    this.tab.set('rule');
    this.closePicker();
    this.pickerOpen.set(false);
    this.focusAfterRender('#graph-panel-title');
  }

  private failEdge(key: string): void {
    const message = this.i18n.t(key);
    this.edgeError.set(message);
    this.liveAlert.set(message);
  }

  private focusAfterRender(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Leaving with unsaved rule drafts: the shared unsaved-changes guard asks this page.
  // ---------------------------------------------------------------------------------------------

  readonly confirmLeave = signal(false);
  private leaveDecision?: Promise<boolean>;
  private leaveResolver?: (leave: boolean) => void;

  readonly leaveMessage = computed(() =>
    this.i18n.t('graphEditor.leave.message', { names: this.dirtyNames().join(', ') }),
  );

  /**
   * Leaving keeps nothing: with drafts, the teacher discards them or stays. Saving from here is
   * not offered, since each owner's rule is saved and confirmed on its own.
   */
  canLeave(): boolean | Promise<boolean> {
    if (this.drafts().size === 0) return true;
    this.confirmLeave.set(true);
    this.leaveDecision ??= new Promise<boolean>(resolve => {
      this.leaveResolver = resolve;
    });
    return this.leaveDecision;
  }

  resolveLeave(leave: boolean): void {
    this.confirmLeave.set(false);
    if (leave) this.drafts.set(new Map());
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

  private announce(key: string, params?: Record<string, string | number>): void {
    this.liveStatus.set(this.i18n.t(key, params));
  }

  protected reasonText(reasons: readonly PrerequisiteRejection[]): string {
    return describePrerequisiteRejection(reasons, (key, params) => this.i18n.t(key, params));
  }

  protected typeLabel(activity: EditorNode): string {
    return activity.type ? this.i18n.t(NODE_TYPE_LABEL[activity.type]) : '';
  }
}
