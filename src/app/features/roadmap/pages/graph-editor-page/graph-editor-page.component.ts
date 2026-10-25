import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCheckbox,
  GenericCurriculumGraph,
  GenericDisclosure,
  GenericInput,
  GenericPageLoading,
  GenericSegmented,
  GenericSelect,
  GenericTabs,
  GenericDataList,
  type GenericCurriculumEdge,
  type GenericDataItem,
  type GenericCurriculumLabels,
  type GenericCurriculumNode,
  type GenericCurriculumRejectedConnection,
  type GenericSegmentedOption,
  type GenericSelectOption,
  type GenericTabItem,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import {
  CATALOG_RELATION_LABEL_KEY,
  CREATEABLE_RELATION_TYPES,
  isCatalogRelationType,
  validateGraphConnection,
} from '../../data-access/roadmap/generic-graph.models';
import type {
  Activity,
  CatalogRelationType,
  PrerequisiteMode,
} from '../../data-access/roadmap/roadmap.models';
import { withSubsections } from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import {
  editorGraphEdgesOf,
  editorNodesOf,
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
  toggleBatchCandidate,
  type BatchApplyMode,
  type BatchRejection,
  type RequirementDraft,
} from '../../domain/requirement-picker';
import { needsRuleTree, ruleLeaves } from '../../domain/rule-tree';
import { NODE_TYPE_LABEL } from '../../ui/labels';
import {
  RequirementsCanvasComponent,
  type RequirementPick,
} from '../../ui/requirements-canvas/requirements-canvas.component';

/** Id of the root group of a rule. */
const ROOT_GROUP = 0;
const ALL_UNITS = 'all';

type EditorMode = 'select' | 'connect';
type PanelTab = 'data' | 'rule';
type SaveState = 'idle' | 'saving' | 'saved' | 'error';

/** A connection the graph asked for, waiting for its type and confirmation in the bar. */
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
    GenericCurriculumGraph,
    GenericDataList,
    GenericDisclosure,
    GenericInput,
    GenericPageLoading,
    GenericSegmented,
    GenericSelect,
    GenericTabs,
    RequirementsCanvasComponent,
    RouterLink,
    TPipe,
  ],
  templateUrl: './graph-editor-page.component.html',
  styleUrl: './graph-editor-page.component.css',
})
export class GraphEditorPageComponent {
  private readonly i18n = inject(I18nPort);
  readonly store = inject(RoadmapStore);
  private readonly route = inject(ActivatedRoute);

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
  }

  // ---------------------------------------------------------------------------------------------
  // Toolbar: presentation state only, never domain state.
  // ---------------------------------------------------------------------------------------------

  readonly mode = signal<EditorMode>('select');
  readonly relationFilter = signal<EditorRelationFilter>('all');
  readonly showHidden = signal(true);
  readonly zoom = signal(1);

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

  readonly graphNodes = computed<GenericCurriculumNode[]>(() =>
    this.nodes().map(node => ({
      id: node.id,
      label: node.name,
      subtitle: this.subtitleOf(node),
      x: node.x,
      y: node.y,
    })),
  );

  readonly graphEdges = computed<GenericCurriculumEdge[]>(() =>
    editorGraphEdgesOf(this.shownRelations()),
  );

  /** Every text of the graph, so nothing falls back to the kit's Spanish unit wording. */
  readonly graphLabels = computed<GenericCurriculumLabels>(() => {
    const t = (key: string): string => this.i18n.t(`graphEditor.graph.${key}`);
    return {
      zoomIn: t('zoomIn'),
      zoomOut: t('zoomOut'),
      zoomReset: t('zoomReset'),
      requires: t('requires'),
      unlocks: t('unlocks'),
      inCycle: t('inCycle'),
      connecting: t('connecting'),
      pickTarget: t('pickTarget'),
      // The graph only proposes the pair: the bar below confirms it, so nothing is «created» yet.
      connected: t('proposed'),
      rejectedSelf: t('rejected.self'),
      rejectedDuplicate: t('rejected.duplicate'),
      rejectedCycle: t('rejected.cycle'),
      cancelled: t('cancelled'),
      selected: t('selected'),
      minimap: t('minimap'),
    };
  });

  /** The relation list: the accessible, typed alternative to the arrows. */
  readonly relationRows = computed(() =>
    this.shownRelations().map(relation => ({
      relation,
      text: this.relationText(relation),
    })),
  );

  private subtitleOf(node: EditorNode): string {
    const parts = [node.unitName];
    if (node.type) parts.push(this.i18n.t(NODE_TYPE_LABEL[node.type]));
    if (!node.mandatory) parts.push(this.i18n.t('graphEditor.node.optional'));
    return parts.join(' · ');
  }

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
  readonly selectedId = linkedSignal<EditorNode[], string | null>({
    source: this.nodes,
    computation: (nodes, previous) => {
      const kept = previous?.value;
      if (kept && nodes.some(node => node.id === kept)) return kept;
      const withRule = nodes.find(node => {
        const activity = this.activities().get(node.id);
        return activity
          ? ruleLeaves(savedNodeRuleOf(activity, this.store.connections())).length > 0
          : false;
      });
      return withRule?.id ?? nodes[0]?.id ?? null;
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

  /** «Datos» tab: read-only facts; editing the node stays in the existing entity editor. */
  readonly ownerFacts = computed<GenericDataItem[]>(() => {
    const owner = this.owner();
    const activity = this.ownerActivity();
    if (!owner || !activity) return [];
    return [
      { label: this.i18n.t('graphEditor.data.name'), value: owner.name },
      { label: this.i18n.t('graphEditor.data.type'), value: this.typeLabel(owner) },
      { label: this.i18n.t('graphEditor.data.unit'), value: owner.unitName },
      {
        label: this.i18n.t('graphEditor.data.mandatory'),
        value: this.i18n.t(owner.mandatory ? 'graphEditor.data.yes' : 'graphEditor.data.no'),
      },
    ];
  });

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

  readonly tab = signal<PanelTab>('rule');

  readonly tabs = computed<GenericTabItem[]>(() => [
    { id: 'data', label: this.i18n.t('graphEditor.panel.tabData') },
    { id: 'rule', label: this.i18n.t('graphEditor.panel.tabRule') },
  ]);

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

  readonly summary = computed(() => {
    const draft = this.draft();
    if (!draft) return '';
    return requirementSummary(draft, id => this.nameOf(id), {
      and: this.i18n.t('rulesWizard.group.and'),
      or: this.i18n.t('rulesWizard.group.or'),
      xp: minXp => this.i18n.t('graphEditor.rule.xpAtLeast', { xp: minXp }),
    });
  });

  readonly opOptions = computed<GenericSegmentedOption[]>(() => [
    { value: 'AND', label: this.i18n.t('graphEditor.rule.opAnd') },
    { value: 'OR', label: this.i18n.t('graphEditor.rule.opOr') },
  ]);

  readonly invalidXpGroup = linkedSignal({ source: this.selectedId, computation: () => -1 });

  readonly saveStatusText = computed(() => {
    if (this.saveState() === 'saving') return this.i18n.t('graphEditor.status.saving');
    if (this.saveState() === 'error') return this.saveError();
    if (this.dirty()) return this.i18n.t('graphEditor.status.unsaved');
    if (this.saveState() === 'saved') return this.i18n.t('graphEditor.status.saved');
    return this.i18n.t('graphEditor.status.clean');
  });

  groupTitle(groupId: number): string {
    return groupId === ROOT_GROUP
      ? this.i18n.t('graphEditor.rule.root')
      : this.i18n.t('graphEditor.rule.subgroup', { n: groupId });
  }

  isActiveGroup(groupId: number): boolean {
    return this.activeGroup() === groupId;
  }

  onSelectNode(node: GenericCurriculumNode): void {
    if (this.mode() === 'connect') return;
    this.selectedId.set(node.id);
    this.clearBatch();
    this.pickerOpen.set(false);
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

  /** «+ Subgrupo»: an empty OR group inside the active one, which becomes active. */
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
    const next = new Map(this.drafts());
    next.delete(id);
    this.drafts.set(next);
    this.activeGroup.set(ROOT_GROUP);
    this.saveState.set('idle');
    this.announce('graphEditor.announce.discarded');
  }

  /**
   * «Guardar regla»: revalidates every leaf and minimum XP, then sends the draft with the store's
   * rule endpoint. The draft is cleared only when the service confirms; a failure keeps it.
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
    if (draft) this.commit(change(draft));
  }

  private commit(draft: RequirementDraft, ownerId = this.selectedId()): void {
    if (!ownerId) return;
    const next = new Map(this.drafts());
    next.set(ownerId, draft);
    this.drafts.set(next);
    if (ownerId === this.selectedId() && !draftHasGroup(draft, this.activeGroup())) {
      this.activeGroup.set(ROOT_GROUP);
    }
    if (this.saveState() !== 'saving') this.saveState.set('idle');
  }

  // ---------------------------------------------------------------------------------------------
  // Candidate picker inside the panel: a batch with a fixed owner.
  // ---------------------------------------------------------------------------------------------

  readonly pickerOpen = signal(false);
  readonly unitFilter = linkedSignal({ source: this.selectedId, computation: () => ALL_UNITS });
  readonly batch = linkedSignal({ source: this.selectedId, computation: (): string[] => [] });
  readonly batchRejected = linkedSignal({
    source: this.selectedId,
    computation: (): readonly BatchRejection[] => [],
  });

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

  /** Units of the candidate list, minus empty ones, filtered by the unit selector. */
  readonly candidateUnits = computed(() => {
    const filter = this.unitFilter();
    return (this.canvas()?.units ?? []).filter(
      unit => unit.items.length > 0 && (filter === ALL_UNITS || unit.id === filter),
    );
  });

  readonly rejectedRows = computed(() =>
    this.batchRejected().map(rejection => ({
      id: rejection.id,
      text: this.i18n.t('requirementsPicker.batch.rejectedRow', {
        name: this.nameOf(rejection.id),
        reason: rejection.reasons.map(reason => this.reasonText([reason])).join('; '),
      }),
    })),
  );

  togglePicker(): void {
    this.pickerOpen.set(!this.pickerOpen());
    if (!this.pickerOpen()) this.clearBatch();
  }

  setUnitFilter(value: string): void {
    this.unitFilter.set(value);
  }

  onCandidateToggled(pick: RequirementPick): void {
    const batch = toggleBatchCandidate(this.batch(), pick.id);
    this.batch.set(batch);
    this.batchRejected.set([]);
    this.announce(
      batch.includes(pick.id)
        ? 'requirementsPicker.announce.batchMarked'
        : 'requirementsPicker.announce.batchUnmarked',
      { name: pick.name, n: batch.length },
    );
  }

  clearBatch(): void {
    this.batch.set([]);
    this.batchRejected.set([]);
  }

  applyBatch(mode: BatchApplyMode): void {
    const draft = this.draft();
    if (!draft) return;
    const target = this.activeGroup();
    const result = applyCandidateBatch(draft, this.batch(), target, mode, this.verdictOf());
    if (!result.ok) {
      this.batchRejected.set(result.rejected);
      if (result.cause !== 'empty')
        this.liveAlert.set(this.i18n.t('requirementsPicker.announce.batchRejected'));
      return;
    }
    this.clearBatch();
    if (result.added.length === 0) {
      this.announce('requirementsPicker.announce.batchNothing');
      return;
    }
    this.commit(result.draft);
    this.announce('requirementsPicker.announce.batchApplied', {
      count: result.added.length,
      group: this.groupTitle(result.groupId ?? target),
    });
  }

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

  onConnect(edge: GenericCurriculumEdge): void {
    this.pending.set({ from: edge.from, to: edge.to });
    this.pendingType.set('REQUIRES');
    this.pendingError.set('');
    this.announce('graphEditor.announce.pending', {
      source: this.nameOf(edge.from),
      target: this.nameOf(edge.to),
    });
  }

  onConnectRejected(rejection: GenericCurriculumRejectedConnection): void {
    this.liveAlert.set(this.i18n.t(`graphEditor.graph.rejected.${rejection.reason}`));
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
    this.pendingError.set('');
    if (announce) this.announce('graphEditor.announce.pendingCancelled');
  }

  private rejectPending(message: string): void {
    this.pendingError.set(message);
    this.liveAlert.set(message);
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
