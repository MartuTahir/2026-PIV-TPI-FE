import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';

import {
  GenericButton,
  GenericButtonStyle,
  GenericIconButton,
  GenericInput,
  GenericModal,
  GenericPageLoading,
  GenericSearchField,
  GenericSegmented,
  GenericSelect,
  GenericTitle,
  GenericTooltip,
  type GenericSegmentedOption,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';
import type {
  Activity,
  PrerequisiteMode,
  RuleGroup,
  Section,
} from '../../data-access/roadmap/roadmap.models';
import {
  isEditableActivity,
  prerequisiteModeOf,
  withSubsections,
} from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import {
  describePrerequisiteRejection,
  type PrerequisiteRejection,
  type PrerequisiteVerdict,
} from '../../domain/prerequisite-policy';
import { savedNodeRuleOf } from '../../domain/graph-editor-projection';
import { regionThemeOf } from '../../domain/region-theme';
import { combinedRuleOf, needsRuleTree, ruleLeaves } from '../../domain/rule-tree';
import {
  addEmptyDraftGroup,
  applyCandidateBatch,
  canvasVerdictOf,
  dissolveDraftGroup,
  draftFromRule,
  draftGroupIds,
  draftLeafIds,
  draftToRule,
  emptyRequirementDraft,
  invalidDraftLeafIds,
  invalidMinXpGroupIds,
  isInternalUrl,
  removeDraftLeaf,
  requirementCanvasOf,
  requirementItemsOf,
  setDraftMinXp,
  setDraftOp,
  type RequirementDraft,
  type RequirementDraftNode,
  type RequirementOwner,
} from '../../domain/requirement-picker';
import { prerequisitesOf } from '../../domain/unlock-rules';
import { NODE_TYPE_LABEL } from '../../ui/labels';

/** Id of the root group: it is the rule itself, not one of its groups. */
const ROOT_GROUP = 0;
const ALL_UNITS = 'all';
type ListFilter = 'all' | 'available' | 'picked';

/** A node inside a unit, as the unfolded row lists it. */
interface UnitContent {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly requires: number;
}

/** A draft that asks for nothing: no requirement and no positive minimum XP. */
function isOpenDraft(draft: RequirementDraft): boolean {
  return draft.operands.length === 0 && !(Number(draft.minXpText) > 0);
}

/** Case- and accent-insensitive text for the search. */
function searchable(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * Prerequisites of a unit or a node (`teacher/course/:id/requirements?owner=section|node&id=…`),
 * opened from the learning map as a secondary workspace.
 *
 * It answers one question: what must the student complete before this one? The candidates are
 * compact cards (units with their biome and node count, or nodes with their type and unit), found
 * by a search; a click picks or unpicks one at once. The rule panel speaks in words: automatic or
 * with prerequisites, «Todas» or «Cualquiera», an optional minimum XP and a summary in plain
 * language. Groups (`A y (B o C)`) live under «Opciones avanzadas», drawn as a tree.
 *
 * Eligibility comes from the shared prerequisite policy: refused candidates stay visible, disabled,
 * with a short reason. Saved prerequisites the policy now refuses stay in the rule, marked, and
 * the save waits until they are removed. «Guardar y volver» uses the node or unit rules endpoint
 * the store already has and returns to `returnUrl`.
 */
@Component({
  selector: 'app-requirements-picker-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BackLinkComponent,
    ErrorStateComponent,
    GenericButton,
    GenericButtonStyle,
    GenericIconButton,
    GenericInput,
    GenericModal,
    GenericPageLoading,
    GenericSearchField,
    GenericSegmented,
    GenericSelect,
    GenericTitle,
    GenericTooltip,
    RouterLink,
    TPipe,
  ],
  templateUrl: './requirements-picker-page.component.html',
  styleUrl: './requirements-picker-page.component.css',
})
export class RequirementsPickerPageComponent {
  private readonly i18n = inject(I18nPort);
  readonly store = inject(RoadmapStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Course of the route; reading it as a signal keeps the page right if only `:id` changes. */
  readonly courseCohortId = toSignal(
    this.route.paramMap.pipe(map(params => params.get('id') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('id') ?? '' },
  );

  private readonly query = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  /** Whose prerequisites are being picked. */
  readonly owner = computed<RequirementOwner>(() =>
    this.query().get('owner') === 'section' ? 'section' : 'node',
  );

  readonly ownerId = computed(() => this.query().get('id') ?? '');

  /** Route reuse must never carry a draft into another node, unit or course. */
  private readonly ownerKey = computed(() =>
    JSON.stringify([this.courseCohortId(), this.owner(), this.ownerId()]),
  );

  /** Where «Volver» goes: the editor that opened the screen, never another site. */
  readonly returnUrl = computed(() => {
    const given = this.query().get('returnUrl');
    if (isInternalUrl(given)) return given;
    const course = this.courseCohortId();
    return course ? `/roadmap/teacher/course/${course}/map` : '/roadmap/teacher';
  });

  readonly backLabel = computed(() =>
    this.i18n.t(
      this.returnUrl().endsWith('/graph')
        ? 'requirementsPicker.backToMap'
        : 'requirementsPicker.back',
    ),
  );

  readonly heading = computed(() =>
    this.i18n.t(
      this.owner() === 'section'
        ? 'requirementsPicker.headingUnit'
        : 'requirementsPicker.headingNode',
      { name: this.canvas()?.ownerName ?? '' },
    ),
  );

  readonly subtitle = computed(() =>
    this.i18n.t(
      this.owner() === 'section'
        ? 'requirementsPicker.subtitleUnit'
        : 'requirementsPicker.subtitleNode',
    ),
  );

  constructor() {
    effect(() => {
      const course = this.courseCohortId();
      if (course) untracked(() => this.store.ensureOpen(course));
    });
  }

  /** Units and nodes with the policy's verdict; `null` while loading or when the owner is gone. */
  readonly canvas = computed(() =>
    requirementCanvasOf(
      this.store.sections(),
      this.owner(),
      this.ownerId(),
      this.store.connections(),
    ),
  );

  /** The policy's verdict per candidate, for adding and for the save boundary. */
  private readonly verdictOf = computed(() => {
    const canvas = this.canvas();
    return canvas
      ? canvasVerdictOf(canvas, this.owner())
      : (): PrerequisiteVerdict => ({ allowed: false, reasons: ['missing'] });
  });

  private readonly sectionsById = computed(
    () => new Map(withSubsections(this.store.sections()).map(section => [section.id, section])),
  );

  private readonly ownerElement = computed<Activity | Section | undefined>(() => {
    const id = this.ownerId();
    const sections = withSubsections(this.store.sections());
    if (this.owner() === 'section') return sections.find(section => section.id === id);
    return sections.flatMap(section => section.activities).find(node => node.id === id);
  });

  /** The rule as it is saved, flat fields included: the starting point of the draft. */
  private readonly savedRule = computed<RuleGroup | undefined>(() => {
    const element = this.ownerElement();
    if (!element) return undefined;
    if ('activities' in element) {
      const section = element;
      if (section.rule && needsRuleTree(section.rule)) return section.rule;
      return {
        op: section.prerequisiteMode ?? 'AND',
        operands: (section.prerequisiteSectionIds ?? []).map(id => ({ elementId: id })),
      };
    }
    const node = element;
    const grouped = combinedRuleOf(node);
    if (grouped) return grouped;
    return {
      op: prerequisiteModeOf(node),
      operands: prerequisitesOf(this.store.connections(), node.id).map(id => ({ elementId: id })),
    };
  });

  /** Elements the policy lets the owner require, never itself. */
  private readonly selectableIds = computed(() => {
    const canvas = this.canvas();
    if (!canvas) return new Set<string>();
    return new Set(
      this.owner() === 'section'
        ? canvas.units.filter(unit => unit.eligible).map(unit => unit.id)
        : requirementItemsOf(canvas)
            .filter(item => item.eligible && !item.self)
            .map(item => item.id),
    );
  });

  /**
   * The saved rule read into the draft. Leaves the policy now refuses, or that are gone, stay in
   * the draft where they were: the screen marks them and the save waits until they are removed.
   */
  private readonly initial = computed<{ draft: RequirementDraft; invalid: string[] }>(() => {
    const saved = this.savedRule();
    if (!saved) return { draft: emptyRequirementDraft(), invalid: [] };
    return draftFromRule(saved, this.selectableIds());
  });

  /** What the teacher changed; `null` means the draft still mirrors the saved rule. */
  private readonly edited = linkedSignal({
    source: this.ownerKey,
    computation: (): RequirementDraft | null => null,
  });
  readonly draft = computed(() => this.edited() ?? this.initial().draft);
  /** Changed only when what would be saved differs: an undone change no longer counts. */
  readonly dirty = computed(() => {
    const edited = this.edited();
    return edited !== null && this.canonical(edited) !== this.canonical(this.initial().draft);
  });
  readonly leafIds = computed(() => draftLeafIds(this.draft()));

  private canonical(draft: RequirementDraft): string {
    return JSON.stringify(draftToRule(draft, id => this.positions().get(id) ?? 0));
  }

  /** Leaves of the current draft the policy refuses: shown, removable, never saved. */
  readonly invalidLeafIds = computed(() => invalidDraftLeafIds(this.draft(), this.verdictOf()));

  /** Names, for the rule tree and the summary. */
  private readonly names = computed(() => {
    const names = new Map<string, string>();
    for (const unit of this.canvas()?.units ?? []) {
      names.set(unit.id, unit.name);
      unit.items.forEach(item => names.set(item.id, item.name));
    }
    return names;
  });

  private nameOf(id: string): string {
    return this.names().get(id) ?? id;
  }

  // ---------------------------------------------------------------------------------------------
  // Left: the candidates, found by a search, picked with one click.
  // ---------------------------------------------------------------------------------------------

  readonly search = linkedSignal({ source: this.ownerKey, computation: () => '' });
  readonly listFilter = linkedSignal<string, ListFilter>({
    source: this.ownerKey,
    computation: () => 'all',
  });
  readonly unitFilter = linkedSignal({ source: this.ownerKey, computation: () => ALL_UNITS });
  readonly filterOptions = computed<GenericSegmentedOption[]>(() => {
    const nodes = this.owner() === 'node' ? 'Nodes' : '';
    return [
      { value: 'all', label: this.i18n.t(`requirementsPicker.filter.all${nodes}`) },
      { value: 'available', label: this.i18n.t('requirementsPicker.filter.available') },
      {
        value: 'picked',
        label: this.i18n.t(`requirementsPicker.filter.picked${nodes}`),
        count: this.leafIds().length,
      },
    ];
  });

  readonly unitOptions = computed<GenericSelectOption[]>(() => [
    { value: ALL_UNITS, label: this.i18n.t('graphEditor.picker.allUnits') },
    ...(this.canvas()?.units ?? [])
      .filter(unit => unit.items.some(item => !item.self))
      .map(unit => ({ value: unit.id, label: unit.name })),
  ]);

  /** Every candidate as a compact card: units for a unit, nodes for a node. */
  private readonly allCandidates = computed(() => {
    const canvas = this.canvas();
    if (!canvas) return [];
    const picked = new Set(this.leafIds());
    if (this.owner() === 'section') {
      return canvas.units
        .filter(unit => unit.id !== this.ownerId())
        .map(unit => {
          const theme = regionThemeOf(this.sectionsById().get(unit.id)?.biome);
          return {
            id: unit.id,
            name: unit.name,
            icon: theme.icon,
            accent: theme.accent,
            meta: this.countText(unit.nodeNames.length),
            unitId: unit.id,
            contents: this.unitContents(unit.id),
            picked: picked.has(unit.id),
            eligible: unit.eligible,
            ...this.refusal(unit.reasons),
          };
        });
    }
    const nodesById = new Map(
      withSubsections(this.store.sections())
        .flatMap(section => section.activities)
        .map(node => [node.id, node]),
    );
    return canvas.units.flatMap(unit => {
      const theme = regionThemeOf(this.sectionsById().get(unit.id)?.biome);
      return unit.items
        .filter(item => !item.self)
        .map(item => {
          const type = nodesById.get(item.id)?.type;
          return {
            id: item.id,
            name: item.name,
            icon: theme.icon,
            accent: theme.accent,
            meta: [type ? this.i18n.t(NODE_TYPE_LABEL[type]) : '', unit.name]
              .filter(Boolean)
              .join(' · '),
            unitId: unit.id,
            contents: [] as readonly UnitContent[],
            picked: picked.has(item.id),
            eligible: item.eligible,
            ...this.refusal(item.reasons),
          };
        });
    });
  });

  readonly candidates = computed(() => {
    const query = searchable(this.search());
    const filter = this.listFilter();
    const unit = this.unitFilter();
    return this.allCandidates().filter(
      candidate =>
        (!query || searchable(`${candidate.name} ${candidate.meta}`).includes(query)) &&
        (unit === ALL_UNITS || candidate.unitId === unit) &&
        (filter === 'all' ||
          (filter === 'picked' ? candidate.picked : candidate.eligible && !candidate.picked)),
    );
  });

  /** The nodes of a unit, with how many prerequisites each one asks for. */
  private unitContents(unitId: string): UnitContent[] {
    const section = this.sectionsById().get(unitId);
    if (!section) return [];
    return section.activities.filter(isEditableActivity).map(node => ({
      id: node.id,
      name: node.name,
      type: this.i18n.t(NODE_TYPE_LABEL[node.type]),
      requires: ruleLeaves(savedNodeRuleOf(node, this.store.connections())).length,
    }));
  }

  /** One unit unfolded at a time, so a long list never grows without end. */
  readonly expandedId = linkedSignal({
    source: this.ownerKey,
    computation: (): string | null => null,
  });

  toggleExpanded(id: string): void {
    this.expandedId.set(this.expandedId() === id ? null : id);
  }

  readonly hasCandidates = computed(() => this.allCandidates().some(item => item.eligible));

  private countText(n: number): string {
    return this.i18n.t(n === 1 ? 'requirementsPicker.nodeOne' : 'requirementsPicker.nodeMany', {
      n,
    });
  }

  /** A short reason for a refused card, and the full one for its tooltip. */
  private refusal(reasons: readonly PrerequisiteRejection[]): { short: string; full: string } {
    if (reasons.length === 0) return { short: '', full: '' };
    return {
      short: this.i18n.t(
        reasons.includes('cycle')
          ? 'requirementsPicker.short.cycle'
          : 'requirementsPicker.short.other',
      ),
      full: this.reasonText(reasons),
    };
  }

  setListFilter(value: string): void {
    if (value === 'all' || value === 'available' || value === 'picked') this.listFilter.set(value);
  }

  /** A click on a row: picks it into the rule, or takes it out. */
  toggleCandidate(id: string): void {
    const name = this.nameOf(id);
    if (this.leafIds().includes(id)) {
      this.commit(removeDraftLeaf(this.draft(), id));
      this.announcement.set(this.i18n.t('requirementsPicker.announce.unpicked', { name }));
      return;
    }
    const result = applyCandidateBatch(this.draft(), [id], ROOT_GROUP, 'active', this.verdictOf());
    if (!result.ok) {
      this.announcement.set(this.i18n.t('requirementsPicker.announce.batchRejected'));
      return;
    }
    if (result.added.length === 0) return;
    this.commit(result.draft);
    this.announcement.set(this.i18n.t('requirementsPicker.announce.picked', { name }));
  }

  // ---------------------------------------------------------------------------------------------
  // Right: access settings. The state is inferred: nothing picked means no prerequisites.
  // ---------------------------------------------------------------------------------------------

  readonly matchOptions = computed<GenericSegmentedOption[]>(() => [
    {
      value: 'AND',
      label: this.i18n.t(
        this.owner() === 'section'
          ? 'requirementsPicker.unlock.all'
          : 'requirementsPicker.unlock.allNodes',
      ),
    },
    { value: 'OR', label: this.i18n.t('requirementsPicker.unlock.any') },
  ]);

  /** «Todas / Cualquiera» only means something once the rule has two or more members. */
  readonly showMatch = computed(() => this.draft().operands.length >= 2);

  readonly hasGroups = computed(() =>
    this.draft().operands.some(operand => operand.kind === 'group'),
  );

  readonly pickedText = computed(() => {
    const n = this.leafIds().length;
    const section = this.owner() === 'section';
    if (n === 0) {
      return this.i18n.t(
        section ? 'requirementsPicker.access.noneUnits' : 'requirementsPicker.access.noneNodes',
      );
    }
    const kind = section ? 'Unit' : 'Node';
    return this.i18n.t(
      n === 1 ? `requirementsPicker.access.one${kind}` : `requirementsPicker.access.many${kind}s`,
      { n },
    );
  });

  setRootOp(value: string): void {
    this.setOp(ROOT_GROUP, value);
  }

  setOp(groupId: number, value: string): void {
    const op: PrerequisiteMode = value === 'OR' ? 'OR' : 'AND';
    this.commit(setDraftOp(this.draft(), groupId, op));
  }

  /** «+ Agregar condición de XP» shows the field; a saved minimum shows it from the start. */
  private readonly xpRequested = linkedSignal({ source: this.ownerKey, computation: () => false });
  readonly showXp = computed(
    () => this.xpRequested() || this.draft().minXpText.trim() !== '' || this.invalidXp(),
  );

  openXp(): void {
    this.xpRequested.set(true);
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLInputElement>('.xp-field input')?.focus(),
      { injector: this.injector },
    );
  }

  removeXp(): void {
    this.xpRequested.set(false);
    this.invalidXp.set(false);
    if (this.draft().minXpText !== '') this.commit(setDraftMinXp(this.draft(), ROOT_GROUP, ''));
  }

  setXp(text: string): void {
    this.invalidXp.set(false);
    this.commit(setDraftMinXp(this.draft(), ROOT_GROUP, text));
  }

  /** «XP mínimo»: its help shows only while the field has focus. */
  readonly xpFocused = signal(false);
  readonly invalidXp = linkedSignal({ source: this.ownerKey, computation: () => false });

  /** The rule in one line: «🔒 Requiere las 3 unidades seleccionadas · 200 XP». */
  readonly summary = computed(() => {
    const draft = this.draft();
    const section = this.owner() === 'section';
    if (isOpenDraft(draft)) {
      return {
        locked: false,
        title: this.i18n.t('requirementsPicker.summary.none'),
        detail: this.i18n.t(
          section ? 'requirementsPicker.summary.openUnit' : 'requirementsPicker.summary.openNode',
        ),
      };
    }
    const xp = Number(draft.minXpText);
    const xpText = xp > 0 ? this.i18n.t('requirementsPicker.xpValue', { xp }) : '';
    const n = this.leafIds().length;
    if (this.hasGroups()) {
      return {
        locked: true,
        title: this.i18n.t('requirementsPicker.summary.combined'),
        detail: [
          this.i18n.t('requirementsPicker.natural.lead', { rule: this.naturalRule(draft) }),
          xpText,
        ]
          .filter(Boolean)
          .join(' · '),
      };
    }
    let title: string;
    if (n === 0) {
      title = this.i18n.t('requirementsPicker.summary.xpOnly');
    } else if (n === 1) {
      title = this.i18n.t('requirementsPicker.summary.one', {
        name: this.nameOf(this.leafIds()[0]),
      });
    } else {
      const kind = section ? 'Units' : 'Nodes';
      const mode = draft.op === 'OR' ? 'any' : 'all';
      title = this.i18n.t(`requirementsPicker.summary.${mode}${kind}`, { n });
    }
    return { locked: true, title, detail: xpText };
  });

  /** A rule in plain words: «Unidad 2 y una de estas: Unidad 3 o Unidad 4». */
  private naturalRule(draft: RequirementDraft): string {
    const joiner = (op: PrerequisiteMode): string =>
      ` ${this.i18n.t(op === 'OR' ? 'requirementsPicker.natural.or' : 'requirementsPicker.natural.and')} `;
    const describe = (node: RequirementDraftNode): string => {
      if (node.kind === 'leaf') return this.nameOf(node.itemId);
      return this.i18n.t(
        node.op === 'OR' ? 'requirementsPicker.natural.anyOf' : 'requirementsPicker.natural.allOf',
        { items: node.operands.map(describe).join(joiner(node.op)) },
      );
    };
    return draft.operands.map(describe).join(joiner(draft.op));
  }

  // ---------------------------------------------------------------------------------------------
  // «Combinar condiciones»: groups such as `A y (B o C)`, in a modal that works on a copy.
  // ---------------------------------------------------------------------------------------------

  /** Offered once there is something to combine (three or more) or the rule already combines. */
  readonly showCombine = computed(() => this.leafIds().length >= 3 || this.hasGroups());

  /** The copy the modal edits; «Aplicar regla» writes it to the draft, «Cancelar» drops it. */
  readonly combo = signal<RequirementDraft | null>(null);
  private readonly comboDraft = computed(() => this.combo() ?? this.draft());

  openCombine(): void {
    this.combo.set(this.draft());
  }

  cancelCombine(): void {
    this.combo.set(null);
  }

  applyCombine(): void {
    const combo = this.combo();
    this.combo.set(null);
    if (!combo) return;
    this.commit(combo);
    this.announcement.set(this.i18n.t('requirementsPicker.announce.combined'));
  }

  private editCombo(change: (draft: RequirementDraft) => RequirementDraft | null): void {
    const next = change(this.comboDraft());
    if (next) this.combo.set(next);
  }

  /** Where each picked element sits in the copy: the main rule (0) or one of its groups. */
  private readonly comboParentOf = computed(() => {
    const parents = new Map<string, number>();
    const visit = (operands: readonly RequirementDraftNode[], groupId: number): void => {
      for (const operand of operands) {
        if (operand.kind === 'leaf') parents.set(operand.itemId, groupId);
        else visit(operand.operands, operand.id);
      }
    };
    visit(this.comboDraft().operands, ROOT_GROUP);
    return parents;
  });

  readonly comboOp = computed(() => this.comboDraft().op);

  /** Every group of the copy with its mode and members, for the left column. */
  readonly comboGroups = computed(() => {
    const groups: {
      id: number;
      title: string;
      op: PrerequisiteMode;
      members: string[];
    }[] = [];
    const visit = (operands: readonly RequirementDraftNode[]): void => {
      for (const operand of operands) {
        if (operand.kind !== 'group') continue;
        groups.push({
          id: operand.id,
          title: this.i18n.t('requirementsPicker.groupLabel', { n: operand.id }),
          op: operand.op,
          members: operand.operands.flatMap(member =>
            member.kind === 'leaf' ? [this.nameOf(member.itemId)] : [],
          ),
        });
        visit(operand.operands);
      }
    };
    visit(this.comboDraft().operands);
    return groups;
  });

  readonly comboPlaceOptions = computed<GenericSelectOption[]>(() => [
    { value: String(ROOT_GROUP), label: this.i18n.t('requirementsPicker.advancedRoot') },
    ...draftGroupIds(this.comboDraft()).map(id => ({
      value: String(id),
      label: this.i18n.t('requirementsPicker.groupLabel', { n: id }),
    })),
  ]);

  readonly comboLeaves = computed(() =>
    draftLeafIds(this.comboDraft()).map(id => ({
      id,
      name: this.nameOf(id),
      place: String(this.comboParentOf().get(id) ?? ROOT_GROUP),
    })),
  );

  /** The copy drawn as the student would read it: «TODAS: A, y CUALQUIERA DE: B, C». */
  readonly comboTree = computed(() => {
    const rows: { key: string; depth: number; kind: 'leaf' | 'group'; text: string }[] = [];
    const visit = (operands: readonly RequirementDraftNode[], depth: number): void => {
      for (const operand of operands) {
        if (operand.kind === 'leaf') {
          rows.push({
            key: `leaf-${operand.itemId}`,
            depth,
            kind: 'leaf',
            text: this.nameOf(operand.itemId),
          });
        } else {
          rows.push({
            key: `group-${operand.id}`,
            depth,
            kind: 'group',
            text: this.i18n.t(
              operand.op === 'OR'
                ? 'requirementsPicker.tree.anyOf'
                : 'requirementsPicker.tree.allOf',
            ),
          });
          visit(operand.operands, depth + 1);
        }
      }
    };
    visit(this.comboDraft().operands, 0);
    return rows;
  });

  setComboOp(groupId: number, value: string): void {
    const op: PrerequisiteMode = value === 'OR' ? 'OR' : 'AND';
    this.editCombo(draft => setDraftOp(draft, groupId, op));
  }

  /** «+ Crear grupo»: an empty «Cualquiera» group the teacher then moves elements into. */
  comboAddGroup(): void {
    this.editCombo(draft => addEmptyDraftGroup(draft, ROOT_GROUP, 'OR')?.draft ?? null);
  }

  /** Moves a picked element into a group, or back to the main rule. */
  comboMoveLeaf(id: string, value: string): void {
    const target = Number(value);
    if (!Number.isInteger(target) || this.comboParentOf().get(id) === target) return;
    this.editCombo(draft => {
      const result = applyCandidateBatch(
        removeDraftLeaf(draft, id),
        [id],
        target,
        'active',
        this.verdictOf(),
      );
      return result.ok && result.added.length > 0 ? result.draft : null;
    });
  }

  /** Removes a group and keeps its members in the main rule. */
  comboRemoveGroup(groupId: number): void {
    this.editCombo(draft => dissolveDraftGroup(draft, groupId));
  }

  // ---------------------------------------------------------------------------------------------
  // Footer: save and go back, or discard.
  // ---------------------------------------------------------------------------------------------

  readonly saving = signal(false);
  readonly saveError = linkedSignal({ source: this.ownerKey, computation: () => '' });

  /** Text for screen readers when something is picked, grouped or removed. */
  readonly announcement = signal('');

  discard(): void {
    this.edited.set(null);
    this.xpRequested.set(false);
    this.combo.set(null);
    this.saveError.set('');
    this.invalidXp.set(false);
    this.announcement.set(this.i18n.t('requirementsPicker.announce.discarded'));
  }

  /**
   * Saves the rule with the endpoint of the store and goes back to the editor. Without changes it
   * just goes back. A minimum XP that is not a whole number of zero or more stops the save.
   */
  save(): void {
    if (this.saving()) return;
    if (!this.dirty()) {
      this.leave();
      return;
    }
    // The final mutation boundary revalidates every leaf: a refused one is never resent.
    if (this.invalidLeafIds().length > 0) {
      this.saveError.set(this.i18n.t('requirementsPicker.invalidBlock'));
      this.announcement.set(this.i18n.t('requirementsPicker.invalidBlock'));
      this.focusById('requirements-rule-title');
      return;
    }
    if (invalidMinXpGroupIds(this.draft()).length > 0) {
      this.invalidXp.set(true);
      this.saveError.set(this.i18n.t('requirementsPicker.xpInvalid'));
      this.announcement.set(this.i18n.t('requirementsPicker.xpInvalid'));
      return;
    }
    const rule = draftToRule(this.draft(), id => this.positions().get(id) ?? 0);
    const choice = {
      mode: rule.op,
      prerequisiteIds: ruleLeaves(rule),
      ...(needsRuleTree(rule) ? { rule } : {}),
    };
    const id = this.ownerId();
    if (!id || !this.canvas() || !this.ownerElement()) return;
    const ownerKey = this.ownerKey();
    this.saveError.set('');
    this.saving.set(true);
    const onOk = (): void => {
      this.saving.set(false);
      if (this.ownerKey() !== ownerKey) return;
      this.leave(true);
    };
    const onError = (): void => {
      this.saving.set(false);
      if (this.ownerKey() !== ownerKey) return;
      this.saveError.set(this.i18n.t('requirementsPicker.saveError'));
    };
    if (this.owner() === 'node') this.store.saveRules(id, choice, onOk, onError);
    else this.store.saveUnitRules(id, choice, onOk, onError);
  }

  /** Leaves the screen; after saving, the editor is told which element was updated. */
  leave(saved = false): void {
    const target = this.returnUrl();
    if (!saved) {
      void this.router.navigateByUrl(target);
      return;
    }
    const tree = this.router.parseUrl(target);
    tree.queryParams = { ...tree.queryParams, requirementsUpdated: this.ownerId() };
    void this.router.navigateByUrl(tree);
  }

  /** Position of each element, so the saved rule keeps course order. */
  private readonly positions = computed(() => {
    const positions = new Map<string, number>();
    const canvas = this.canvas();
    if (!canvas) return positions;
    if (this.owner() === 'section') {
      canvas.units.forEach(unit => positions.set(unit.id, unit.order));
    } else {
      requirementItemsOf(canvas).forEach(item => positions.set(item.id, item.index));
    }
    return positions;
  });

  /** Why the policy now refuses a saved leaf. */
  private invalidNote(id: string): string {
    return this.i18n.t('requirementsPicker.invalidNote', {
      reason: this.reasonText(this.verdictOf()(id).reasons),
    });
  }

  /** The policy's reasons in words. */
  private reasonText(reasons: readonly PrerequisiteRejection[]): string {
    return describePrerequisiteRejection(reasons, (key, params) => this.i18n.t(key, params));
  }

  /** Writes a new draft. */
  private commit(draft: RequirementDraft): void {
    this.edited.set(draft);
    if (this.invalidLeafIds().length === 0 && this.saveError()) this.saveError.set('');
  }

  /** Sends the focus to a heading that stayed on screen after the control used was removed. */
  private focusById(id: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(`#${id}`)?.focus(), {
      injector: this.injector,
    });
  }
}
