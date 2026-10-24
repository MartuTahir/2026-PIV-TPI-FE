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
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericIcon,
  GenericInput,
  GenericPageLoading,
  GenericSegmented,
  type GenericSegmentedOption,
  GenericSelect,
  type GenericSelectOption,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';
import type {
  Activity,
  PrerequisiteMode,
  RuleElementType,
  RuleGroup,
  Section,
} from '../../data-access/roadmap/roadmap.models';
import { prerequisiteModeOf, withSubsections } from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { combinedRuleOf, needsRuleTree, ruleLeaves } from '../../domain/rule-tree';
import {
  dissolveDraftGroup,
  draftFromRule,
  draftGroupIds,
  draftLeafIds,
  draftToRule,
  emptyRequirementDraft,
  groupMarkedOperands,
  invalidMinXpGroupIds,
  isInternalUrl,
  isRequirementSelectable,
  lastGroupId,
  removeDraftLeaf,
  requirementCanvasOf,
  requirementClosesCycle,
  requirementGroupViews,
  requirementItemsOf,
  requirementSummary,
  setDraftMinXp,
  setDraftOp,
  toggleDraftLeaf,
  type RequirementDraft,
  type RequirementOwner,
  type RequirementRef,
} from '../../domain/requirement-picker';
import { prerequisitesOf } from '../../domain/unlock-rules';
import {
  RequirementsCanvasComponent,
  type RequirementPick,
} from '../../ui/requirements-canvas/requirements-canvas.component';

/** Id of the root group: it is the rule itself, not one of its groups. */
const ROOT_GROUP = 0;

/** Option of the canvas filters that means "no filter": every section, or every zone. */
const ALL_OPTION = 'all';

/**
 * Screen that picks the prerequisites of a node or a unit over a simplified canvas
 * (`teacher/course/:id/requirements?owner=node|section&id=…&returnUrl=…`).
 *
 * The canvas draws each unit as a big shape with its nodes inside; any node, unit or subsection of
 * the roadmap can be picked, before or after the owner, but never the owner itself, its own unit
 * or an optional node. What is picked becomes the rule: a flat list, or groups of AND / OR with
 * their own minimum XP
 * (`A y (B o C) · 200 XP`), nesting as deep as the teacher needs. `Guardar y volver` saves it with
 * the node or unit rules endpoint the store already uses and returns to `returnUrl`, where the
 * editor reads the rule again; `Volver` leaves without saving.
 *
 * Accessibility: everything is a real button, the arrow keys walk the canvas, every change is
 * announced in a live region, and picked, refused and grouped states are said in words, never
 * only in colour.
 */
@Component({
  selector: 'app-requirements-picker-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BackLinkComponent,
    ErrorStateComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericIcon,
    GenericInput,
    GenericPageLoading,
    GenericSegmented,
    GenericSelect,
    GenericTitle,
    RequirementsCanvasComponent,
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

  /** Where `Volver` goes: the editor that opened the screen, never another site. */
  readonly returnUrl = computed(() => {
    const given = this.query().get('returnUrl');
    if (isInternalUrl(given)) return given;
    const course = this.courseCohortId();
    return course ? `/roadmap/teacher/course/${course}/map` : '/roadmap/teacher';
  });

  /** First part of the title ("Prerrequisitos del nodo"); the name goes apart, highlighted. */
  readonly headingPrefix = computed(() =>
    this.i18n.t(
      this.owner() === 'section'
        ? 'requirementsPicker.headingUnitPrefix'
        : 'requirementsPicker.headingNodePrefix',
    ),
  );

  /** Name of the node or unit whose rule is being edited. */
  readonly ownerName = computed(() => this.nameOrUnnamed(this.canvas()?.ownerName));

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

  /** Units and nodes the canvas draws; `null` while loading or when the owner is not in the roadmap. */
  private readonly baseCanvas = computed(() =>
    requirementCanvasOf(this.store.sections(), this.owner(), this.ownerId()),
  );

  /**
   * The canvas plus the cycle check: a candidate that already leads to the owner is marked so the
   * canvas refuses it and says why. The backend still rejects the rule if it arrives anyway.
   */
  readonly canvas = computed(() => {
    const base = this.baseCanvas();
    if (!base) return null;
    const sections = this.store.sections();
    const connections = this.store.connections();
    const owner = this.owner();
    const ownerId = this.ownerId();
    const closes = (id: string): boolean =>
      requirementClosesCycle(sections, connections, owner, ownerId, id);
    return {
      ...base,
      units: base.units.map(unit => ({
        ...unit,
        cycle: closes(unit.id),
        items: unit.items.map(item => ({
          ...item,
          cycle: !item.self && closes(item.id),
        })),
      })),
    };
  });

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

  /** Elements the owner may require: any node or unit of the roadmap, except the refused ones. */
  private readonly selectableIds = computed(() => {
    const canvas = this.canvas();
    if (!canvas) return new Set<string>();
    return new Set([
      ...canvas.units.filter(unit => isRequirementSelectable(unit)).map(unit => unit.id),
      ...requirementItemsOf(canvas)
        .filter(item => isRequirementSelectable(item))
        .map(item => item.id),
    ]);
  });

  /**
   * The saved rule read into the draft. Leaves that are gone, or that the rules no longer allow,
   * are left out and counted in `dropped`: the screen says so before the teacher saves.
   */
  private readonly initial = computed<{ draft: RequirementDraft; dropped: string[] }>(() => {
    const saved = this.savedRule();
    if (!saved) return { draft: emptyRequirementDraft(), dropped: [] };
    return draftFromRule(saved, this.selectableIds());
  });

  /** What the teacher changed; `null` means the draft still mirrors the saved rule. */
  private readonly edited = linkedSignal({
    source: this.ownerKey,
    computation: (): RequirementDraft | null => null,
  });
  readonly draft = computed(() => this.edited() ?? this.initial().draft);
  readonly droppedCount = computed(() => this.initial().dropped.length);
  readonly leafIds = computed(() => draftLeafIds(this.draft()));

  /** Names and units, for the picked list and the summary. */
  private readonly details = computed(() => {
    const map = new Map<string, { name: string; unitName: string }>();
    const canvas = this.canvas();
    if (!canvas) return map;
    canvas.units.forEach(unit => {
      map.set(unit.id, { name: unit.name, unitName: '' });
      unit.items.forEach(item => map.set(item.id, { name: item.name, unitName: unit.name }));
    });
    return map;
  });

  readonly pickedRows = computed(() =>
    this.leafIds().map(id => {
      const detail = this.details().get(id);
      return { id, name: this.nameOf(id), unitName: detail?.unitName ?? '' };
    }),
  );

  /** Name of a picked element; an unknown or unnamed one never shows its id (K-05). */
  private nameOf(id: string): string {
    return this.nameOrUnnamed(this.details().get(id)?.name);
  }

  /** A trimmed name, or the shared "unnamed element" text when there is none (K-05). */
  private nameOrUnnamed(name: string | undefined): string {
    const trimmed = name?.trim();
    if (trimmed) return trimmed;
    return this.i18n.t('common.unnamedElement');
  }

  /** Position and type of each element, so the saved rule keeps course order and its wire types. */
  private readonly positions = computed(() => {
    const map = new Map<string, number>();
    const canvas = this.canvas();
    if (!canvas) return map;
    let position = 0;
    canvas.units.forEach(unit => {
      map.set(unit.id, position++);
      unit.items.forEach(item => map.set(item.id, position++));
    });
    return map;
  });

  /** What each id points to on the wire, so a node rule can name units and vice versa. */
  private readonly elementTypes = computed(() => {
    const map = new Map<string, RuleElementType>();
    const canvas = this.canvas();
    if (!canvas) return map;
    canvas.units.forEach(unit => {
      map.set(unit.id, 'SECTION');
      unit.items.forEach(item => map.set(item.id, 'NODE'));
    });
    return map;
  });

  /** Groups the teacher marked to wrap them in a new one, which is how groups nest. */
  readonly markedGroups = linkedSignal({
    source: this.ownerKey,
    computation: (): number[] => [],
  });

  /** Root and groups, flattened with their depth for the group list. */
  readonly groupViews = computed(() => {
    const showRoot = this.draft().operands.length > 0 || this.owner() === 'section';
    return requirementGroupViews(
      this.draft(),
      id => this.nameOf(id),
      id => this.i18n.t('requirementsPicker.groupLabel', { n: id }),
    ).filter(group => group.id !== ROOT_GROUP || showRoot);
  });

  /** Whether a group can be created: there is something marked to wrap. */
  readonly canGroup = computed(() => this.groupingRefs().length > 0);

  /** A group minimum the teacher typed wrong; saving waits until it is fixed. */
  private readonly invalidGroup = linkedSignal({ source: this.ownerKey, computation: () => -1 });
  readonly saving = signal(false);
  readonly saveError = linkedSignal({ source: this.ownerKey, computation: () => '' });

  /** Text for screen readers when something is picked, grouped or removed. */
  readonly announcement = signal('');

  readonly summary = computed(() => {
    const draft = this.draft();
    return requirementSummary(draft, id => this.nameOf(id), {
      and: this.i18n.t('rulesWizard.group.and'),
      or: this.i18n.t('rulesWizard.group.or'),
      xp: minXp => this.i18n.t('requirementsPicker.xpValue', { xp: minXp }),
    });
  });

  /** Whether the canvas is worth drawing: the owner alone has nothing to require. */
  readonly hasCandidates = computed(() => {
    const canvas = this.canvas();
    if (!canvas) return false;
    return (
      canvas.units.some(unit => isRequirementSelectable(unit)) ||
      requirementItemsOf(canvas).some(item => isRequirementSelectable(item))
    );
  });

  /** Section the canvas is narrowed to; the `ALL` sentinel shows every section of the course. */
  readonly sectionFilter = linkedSignal({
    source: this.ownerKey,
    computation: () => ALL_OPTION,
  });

  /** Zone of the chosen section the canvas is narrowed to; `ALL` shows the whole section. */
  readonly subsectionFilter = linkedSignal({
    source: this.sectionFilter,
    computation: () => ALL_OPTION,
  });

  /** First filter: the top-level units, in course order. */
  readonly sectionOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const units = this.canvas()?.units ?? [];
    return [
      { value: ALL_OPTION, label: this.i18n.t('requirementsPicker.filterSectionAll') },
      ...units
        .filter(unit => (unit.pathIds?.length ?? 1) === 1)
        .map(unit => ({ value: unit.id, label: unit.name })),
    ];
  });

  /** Second filter: the zones of the chosen section, only when it has some. */
  readonly subsectionOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const section = this.sectionFilter();
    const units = this.canvas()?.units ?? [];
    const zones =
      section === ALL_OPTION
        ? []
        : units.filter(unit => {
            const path = unit.pathIds ?? [unit.id];
            return path.length > 1 && path[path.length - 2] === section;
          });
    if (zones.length === 0) return [];
    return [
      { value: ALL_OPTION, label: this.i18n.t('requirementsPicker.filterSubsectionAll') },
      ...zones.map(unit => ({ value: unit.id, label: unit.name })),
    ];
  });

  /** The zone filter only exists once there is a section with subsections to narrow down. */
  readonly hasSubsectionFilter = computed(() => this.subsectionOptions().length > 1);

  /**
   * Units the canvas draws after the filters: a section and its zones, or one zone and its own
   * zones. Filtering only hides candidates; whatever is already marked stays in the rule.
   */
  readonly visibleUnits = computed(() => {
    const units = this.canvas()?.units ?? [];
    const section = this.sectionFilter();
    if (section === ALL_OPTION) return units;
    const zone = this.subsectionFilter();
    const chosen = zone === ALL_OPTION ? section : zone;
    return units.filter(unit => (unit.pathIds ?? [unit.id]).includes(chosen));
  });

  /** All / any of the marked elements, as the options of the selector at the top of the rule. */
  readonly rootOpOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'AND', label: this.i18n.t('requirementsPicker.opAnd') },
      { value: 'OR', label: this.i18n.t('requirementsPicker.opOr') },
    ];
  });

  /** How the marked elements combine at the root of the rule. */
  readonly rootOp = computed(() => this.draft().op);

  /**
   * The rule in words only adds something when it is not just a list: groups, or "any of them".
   * A plain list already says it all, so the summary stays out of sight (but still announced).
   */
  readonly showsSummary = computed(
    () =>
      this.groupViews().some(group => group.id !== ROOT_GROUP) ||
      (this.rootOperandCount() > 1 && this.rootOp() === 'OR'),
  );

  /** The all / any choice only means something with two or more elements at the root. */
  readonly rootOperandCount = computed(() => this.draft().operands.length);

  /**
   * The groups are the advanced part of the rule: they stay folded until the rule already has one,
   * so a teacher who only marks elements never has to read about them.
   */
  readonly advancedOpen = linkedSignal(() =>
    this.groupViews().some(group => group.id !== ROOT_GROUP),
  );

  /** How the marked elements combine at the root of the rule, in words. */
  readonly relationText = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      this.draft().op === 'OR'
        ? 'requirementsPicker.relationAny'
        : 'requirementsPicker.relationAll',
    );
  });

  /** Narrows the canvas to a section and says how many elements are left. */
  setSectionFilter(value: string): void {
    this.sectionFilter.set(value);
    this.announceFilter();
  }

  /** Narrows the canvas to one zone of the chosen section. */
  setSubsectionFilter(value: string): void {
    this.subsectionFilter.set(value);
    this.announceFilter();
  }

  private announceFilter(): void {
    this.announcement.set(
      this.i18n.t('requirementsPicker.announce.filtered', { n: this.visibleUnits().length }),
    );
  }

  protected groupTitle(groupId: number): string {
    return groupId === ROOT_GROUP
      ? this.i18n.t('requirementsPicker.rootGroup')
      : this.i18n.t('requirementsPicker.groupLabel', { n: groupId });
  }

  protected xpLabel(groupId: number): string {
    return this.i18n.t(
      groupId === ROOT_GROUP ? 'requirementsPicker.xpLabelRoot' : 'requirementsPicker.xpLabel',
      { n: groupId },
    );
  }

  protected xpError(groupId: number): string {
    return this.invalidGroup() === groupId ? this.i18n.t('requirementsPicker.xpInvalid') : '';
  }

  /** The minimum XP only makes sense where there is something to unlock: a unit or a real group. */
  protected showsXp(groupId: number, members: number): boolean {
    return this.owner() === 'section' || groupId !== ROOT_GROUP || members > 0;
  }

  protected isMarked(groupId: number): boolean {
    return this.markedGroups().includes(groupId);
  }

  /** Marks a whole group, so the next «Agrupar en…» nests it instead of taking it apart. */
  protected toggleMark(groupId: number): void {
    const marked = this.markedGroups();
    this.markedGroups.set(
      marked.includes(groupId) ? marked.filter(id => id !== groupId) : [...marked, groupId],
    );
    this.announcement.set(
      this.i18n.t(
        this.isMarked(groupId)
          ? 'requirementsPicker.announce.groupMarked'
          : 'requirementsPicker.announce.groupUnmarked',
        { n: groupId },
      ),
    );
  }

  /** A click on the canvas: the element goes into the rule or comes out of it. */
  onToggled(pick: RequirementPick): void {
    // The canvas already refuses a blocked target; the page refuses it again, so a stale click can
    // never put the owner, its own unit or an optional node into the rule.
    if (!this.selectableIds().has(pick.id)) {
      this.announcement.set(this.i18n.t('requirementsPicker.canvas.blocked', { name: pick.name }));
      return;
    }
    // Ctrl/Cmd+click is the multi-select gesture: it only adds, so the earlier picks stay marked.
    if (pick.additive && !pick.selected) return;
    this.commit(toggleDraftLeaf(this.draft(), pick.id));
    this.announcement.set(
      this.i18n.t(
        pick.selected
          ? 'requirementsPicker.announce.picked'
          : 'requirementsPicker.announce.unpicked',
        { name: pick.name },
      ),
    );
  }

  /** Takes an element out of the rule from the picked list or from a group. */
  removeLeaf(id: string): void {
    const name = this.nameOf(id);
    this.commit(removeDraftLeaf(this.draft(), id));
    this.announcement.set(this.i18n.t('requirementsPicker.announce.unpicked', { name }));
    // The button that removed it is gone: the focus goes to the list instead of being lost.
    this.focusHeading('requirements-picked-title');
  }

  /** Wraps everything marked in a new AND or OR group; a single element is a valid group. */
  group(op: PrerequisiteMode): void {
    const refs = this.groupingRefs();
    if (refs.length === 0) return;
    const id = lastGroupId(this.draft()) + 1;
    this.commit(groupMarkedOperands(this.draft(), refs, op, id));
    this.markedGroups.set([]);
    this.announcement.set(
      this.i18n.t('requirementsPicker.announce.grouped', { n: id, count: refs.length }),
    );
  }

  /** Removes a group and keeps its members, so nothing picked is lost. */
  removeGroup(groupId: number): void {
    this.commit(dissolveDraftGroup(this.draft(), groupId));
    this.markedGroups.set(this.markedGroups().filter(id => id !== groupId));
    this.announcement.set(this.i18n.t('requirementsPicker.announce.groupRemoved', { n: groupId }));
    this.focusHeading('requirements-groups-title');
  }

  /** The all / any selector of the rule: combines the marked elements at the root. */
  setRootOp(value: string): void {
    this.setOp(ROOT_GROUP, value === 'OR' ? 'OR' : 'AND');
  }

  setOp(groupId: number, op: PrerequisiteMode): void {
    this.commit(setDraftOp(this.draft(), groupId, op));
  }

  setXp(groupId: number, text: string): void {
    this.invalidGroup.set(-1);
    this.commit(setDraftMinXp(this.draft(), groupId, text));
  }

  /**
   * Saves the rule with the endpoint of the store and goes back to the editor. A minimum XP that
   * is not a whole number of zero or more stops the save and shows where.
   */
  save(): void {
    if (this.saving()) return;
    const invalid = invalidMinXpGroupIds(this.draft());
    if (invalid.length > 0) {
      this.invalidGroup.set(invalid[0]);
      this.announcement.set(this.i18n.t('requirementsPicker.xpInvalid'));
      this.focusGroup(invalid[0]);
      return;
    }
    const rule = draftToRule(
      this.draft(),
      id => this.positions().get(id) ?? 0,
      id => this.elementTypes().get(id),
    );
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

  /** Writes a new draft, which is also what clears the teacher's «edited» state tracking. */
  private commit(draft: RequirementDraft): void {
    this.edited.set(draft);
    const existing = new Set(draftGroupIds(draft));
    this.markedGroups.set(this.markedGroups().filter(id => existing.has(id)));
  }

  /**
   * What «Agrupar en…» wraps: the leaves at the root of the rule plus the marked groups. Leaves
   * already inside a group stay there, so pressing the button twice never reorders the tree.
   */
  private groupingRefs(): RequirementRef[] {
    const rootLeaves: RequirementRef[] = this.draft().operands.flatMap(operand =>
      operand.kind === 'leaf' ? [{ kind: 'leaf' as const, itemId: operand.itemId }] : [],
    );
    const groups: RequirementRef[] = this.markedGroups()
      .filter(id => draftGroupIds(this.draft()).includes(id))
      .map(groupId => ({ kind: 'group' as const, groupId }));
    return [...rootLeaves, ...groups];
  }

  /** Sends the focus to the minimum XP field of a group, after the error is on screen. */
  private focusGroup(groupId: number): void {
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLInputElement>(`[data-group="${groupId}"] input`)
          ?.focus(),
      { injector: this.injector },
    );
  }

  /** Sends the focus to a heading that stayed on screen after the control used was removed. */
  private focusHeading(id: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(`#${id}`)?.focus(), {
      injector: this.injector,
    });
  }
}
