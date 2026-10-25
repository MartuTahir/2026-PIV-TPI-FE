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
  GenericCallout,
  GenericInput,
  GenericPageLoading,
  GenericTitle,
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
import { prerequisiteModeOf, withSubsections } from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import {
  describePrerequisiteRejection,
  type PrerequisiteRejection,
  type PrerequisiteVerdict,
} from '../../domain/prerequisite-policy';
import { combinedRuleOf, needsRuleTree, ruleLeaves } from '../../domain/rule-tree';
import {
  applyCandidateBatch,
  canvasVerdictOf,
  dissolveDraftGroup,
  draftFromRule,
  draftGroupIds,
  draftHasGroup,
  draftLeafIds,
  draftToRule,
  emptyRequirementDraft,
  groupMarkedOperands,
  invalidDraftLeafIds,
  invalidMinXpGroupIds,
  isInternalUrl,
  lastGroupId,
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

/**
 * Screen that picks the prerequisites of a node or a unit over a simplified canvas
 * (`teacher/course/:id/requirements?owner=node|section&id=…&returnUrl=…`).
 *
 * The canvas draws each unit as a big shape with its nodes inside. Eligibility comes from the
 * shared prerequisite policy, never from display order: refused elements say why. The owner is
 * fixed by the route; marking candidates fills a batch kept apart from the draft, and applying it
 * revalidates the whole batch and adds it, all or nothing, to the active group or wraps it in a new
 * AND / OR group there (`A y (B o C) · 200 XP`). Saved prerequisites the policy now refuses stay
 * visible and removable, and the save waits until they are removed. `Guardar y volver` saves with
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
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericInput,
    GenericPageLoading,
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

  /** Units and nodes the canvas draws; `null` while loading or when the owner is not in the roadmap. */
  readonly canvas = computed(() =>
    requirementCanvasOf(
      this.store.sections(),
      this.owner(),
      this.ownerId(),
      this.store.connections(),
    ),
  );

  /** The policy's verdict per candidate, for the batch apply and the save boundary. */
  private readonly verdictOf = computed(() => {
    const canvas = this.canvas();
    return canvas
      ? canvasVerdictOf(canvas, this.owner())
      : (): PrerequisiteVerdict => ({ allowed: false, reasons: ['missing'] });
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
  readonly leafIds = computed(() => draftLeafIds(this.draft()));

  /** Leaves of the current draft the policy refuses: shown, removable, never saved. */
  readonly invalidLeafIds = computed(() => invalidDraftLeafIds(this.draft(), this.verdictOf()));

  /** Names and units, for the picked list and the summary. */
  private readonly details = computed(() => {
    const map = new Map<string, { name: string; unitName: string }>();
    const canvas = this.canvas();
    if (!canvas) return map;
    if (this.owner() === 'section') {
      canvas.units.forEach(unit => map.set(unit.id, { name: unit.name, unitName: '' }));
    } else {
      canvas.units.forEach(unit =>
        unit.items.forEach(item => map.set(item.id, { name: item.name, unitName: unit.name })),
      );
    }
    return map;
  });

  readonly pickedRows = computed(() => {
    const invalid = new Set(this.invalidLeafIds());
    return this.leafIds().map(id => {
      const detail = this.details().get(id);
      return {
        id,
        name: detail?.name ?? id,
        unitName: detail?.unitName ?? '',
        invalidNote: invalid.has(id)
          ? this.i18n.t('requirementsPicker.invalidNote', {
              reason: this.reasonText(this.verdictOf()(id).reasons),
            })
          : '',
      };
    });
  });

  /**
   * Candidates marked on the canvas, in marking order. They are not part of the rule until
   * applied; reloading another owner starts an empty batch.
   */
  readonly batch = linkedSignal({ source: this.ownerKey, computation: (): string[] => [] });

  /** Group the batch goes into: the root (0) until the teacher picks another one. */
  readonly activeGroup = linkedSignal({ source: this.ownerKey, computation: () => ROOT_GROUP });

  /** Why the last apply was refused, so the teacher sees every reason; empty when it was not. */
  readonly batchRejected = linkedSignal({
    source: this.ownerKey,
    computation: (): readonly BatchRejection[] => [],
  });
  readonly batchGroupMissing = linkedSignal({ source: this.ownerKey, computation: () => false });

  readonly batchRows = computed(() =>
    this.batch().map(id => ({ id, name: this.details().get(id)?.name ?? id })),
  );

  readonly rejectedRows = computed(() =>
    this.batchRejected().map(rejection => ({
      id: rejection.id,
      text: this.i18n.t('requirementsPicker.batch.rejectedRow', {
        name: this.details().get(rejection.id)?.name ?? rejection.id,
        reason: rejection.reasons.map(reason => this.reasonText([reason])).join('; '),
      }),
    })),
  );

  /** Position of each element, so the saved rule keeps course order. */
  private readonly positions = computed(() => {
    const map = new Map<string, number>();
    const canvas = this.canvas();
    if (!canvas) return map;
    if (this.owner() === 'section') {
      canvas.units.forEach(unit => map.set(unit.id, unit.order));
    } else {
      requirementItemsOf(canvas).forEach(item => map.set(item.id, item.index));
    }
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
      id => this.details().get(id)?.name ?? id,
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
    return requirementSummary(draft, id => this.details().get(id)?.name ?? id, {
      and: this.i18n.t('rulesWizard.group.and'),
      or: this.i18n.t('rulesWizard.group.or'),
      xp: minXp => this.i18n.t('requirementsPicker.xpValue', { xp: minXp }),
    });
  });

  /** Whether the canvas is worth drawing: a node owner alone in its unit has nothing to require. */
  readonly hasCandidates = computed(() =>
    this.owner() === 'section'
      ? (this.canvas()?.units ?? []).some(unit => unit.eligible)
      : requirementItemsOf(this.canvas() ?? { ownerName: '', units: [] }).some(
          item => item.eligible && !item.self,
        ),
  );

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

  /** A click on the canvas marks or unmarks a candidate of the batch; the rule does not change. */
  onToggled(pick: RequirementPick): void {
    const batch = toggleBatchCandidate(this.batch(), pick.id);
    this.batch.set(batch);
    this.batchRejected.set([]);
    this.batchGroupMissing.set(false);
    this.announcement.set(
      this.i18n.t(
        batch.includes(pick.id)
          ? 'requirementsPicker.announce.batchMarked'
          : 'requirementsPicker.announce.batchUnmarked',
        { name: pick.name, n: batch.length },
      ),
    );
  }

  clearBatch(): void {
    this.batch.set([]);
    this.batchRejected.set([]);
    this.batchGroupMissing.set(false);
  }

  /** Picks the group the next apply targets; it never edits the rule by itself. */
  setActiveGroup(groupId: number): void {
    this.activeGroup.set(groupId);
    this.announcement.set(
      this.i18n.t('requirementsPicker.announce.activeGroup', { group: this.groupTitle(groupId) }),
    );
  }

  protected isActiveGroup(groupId: number): boolean {
    return this.activeGroup() === groupId;
  }

  protected activeGroupTitle(): string {
    return this.groupTitle(this.activeGroup());
  }

  /**
   * Revalidates the whole batch against the latest draft and applies it all or nothing: to the
   * active group, or wrapped in a new AND / OR group inside it. A refusal leaves the draft as it
   * was and lists every reason.
   */
  applyBatch(mode: BatchApplyMode): void {
    const target = this.activeGroup();
    const result = applyCandidateBatch(this.draft(), this.batch(), target, mode, this.verdictOf());
    if (!result.ok) {
      this.batchRejected.set(result.rejected);
      this.batchGroupMissing.set(result.cause === 'group-missing');
      if (result.cause !== 'empty') {
        this.announcement.set(
          this.i18n.t(
            result.cause === 'group-missing'
              ? 'requirementsPicker.batch.groupMissing'
              : 'requirementsPicker.announce.batchRejected',
          ),
        );
      }
      return;
    }
    this.batch.set([]);
    this.batchRejected.set([]);
    this.batchGroupMissing.set(false);
    if (result.added.length === 0) {
      this.announcement.set(this.i18n.t('requirementsPicker.announce.batchNothing'));
      return;
    }
    this.commit(result.draft);
    this.announcement.set(
      this.i18n.t('requirementsPicker.announce.batchApplied', {
        count: result.added.length,
        group: this.groupTitle(result.groupId ?? target),
      }),
    );
  }

  /** The policy's reasons in words, for notes and refusals. */
  private reasonText(reasons: readonly PrerequisiteRejection[]): string {
    return describePrerequisiteRejection(reasons, (key, params) => this.i18n.t(key, params));
  }

  /** Takes an element out of the rule from the picked list or from a group. */
  removeLeaf(id: string): void {
    const name = this.details().get(id)?.name ?? id;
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
    // The final mutation boundary revalidates every leaf: a refused one is never resent.
    if (this.invalidLeafIds().length > 0) {
      this.saveError.set(this.i18n.t('requirementsPicker.invalidBlock'));
      this.announcement.set(this.i18n.t('requirementsPicker.invalidBlock'));
      this.focusHeading('requirements-picked-title');
      return;
    }
    const invalid = invalidMinXpGroupIds(this.draft());
    if (invalid.length > 0) {
      this.invalidGroup.set(invalid[0]);
      this.announcement.set(this.i18n.t('requirementsPicker.xpInvalid'));
      this.focusGroup(invalid[0]);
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

  /** Writes a new draft, which is also what clears the teacher's «edited» state tracking. */
  private commit(draft: RequirementDraft): void {
    this.edited.set(draft);
    const existing = new Set(draftGroupIds(draft));
    this.markedGroups.set(this.markedGroups().filter(id => existing.has(id)));
    // A removed group can no longer receive the batch: the root takes over, announced on apply.
    if (!draftHasGroup(draft, this.activeGroup())) this.activeGroup.set(ROOT_GROUP);
    if (this.invalidLeafIds().length === 0 && this.saveError()) this.saveError.set('');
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
