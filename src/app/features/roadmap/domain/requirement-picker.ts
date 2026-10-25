import type {
  Connection,
  PrerequisiteMode,
  RuleElementType,
  RuleGroup,
  RuleNode,
  Section,
} from '../data-access/roadmap/roadmap.models';
import {
  isEditableActivity,
  sectionPath,
  withSubsections,
} from '../data-access/roadmap/roadmap.models';
import { isRuleGroup, isValidMinXp, needsRuleTree, parseMinXp, ruleLeafRefs } from './rule-tree';

/**
 * What the requirements picker edits: the prerequisites of a node or of a unit. Any node, unit or
 * subsection of the same roadmap may be a prerequisite, whether it comes before or after in the
 * order; the backend rejects cycles, and an optional node can never be a prerequisite of another
 * element (it may have its own rules). This module offers the candidates, refuses what cannot be
 * marked and says why, so the canvas and the page never disagree.
 */
export type RequirementOwner = 'node' | 'section';

/** A node of the canvas: one prerequisite the rule can name. */
export interface RequirementItem {
  readonly id: string;
  readonly name: string;
  /** It may be named by the rule: it is not the owner, not optional and not inside the owner unit. */
  readonly eligible: boolean;
  /** The owner itself: shown to place it, never selectable. */
  readonly self: boolean;
  /** An optional node: it may have rules, but it cannot block another element. */
  readonly optional: boolean;
  /** It belongs to the unit being configured, which would leave the unit impossible to open. */
  readonly ownUnit: boolean;
  /** Requiring it would close a cycle between nodes and units. */
  readonly cycle?: boolean;
  /** 0-based position among the items of its unit, used to keep the rule in course order. */
  readonly index: number;
}

/** A unit of the canvas: a big shape with its nodes inside. */
export interface RequirementUnit {
  readonly id: string;
  readonly name: string;
  readonly order: number;
  /** The unit may be named by the rule: it is not the owner, nor above or below it. */
  readonly eligible: boolean;
  /** The unit of the owner: drawn to place the teacher, never selectable as a prerequisite. */
  readonly self: boolean;
  /** A unit that holds the owner: naming it would require something that already contains it. */
  readonly ancestor?: boolean;
  /** A unit or zone inside the owner: naming it would require something the owner contains. */
  readonly descendant?: boolean;
  /** Requiring it would close a cycle between nodes and units. */
  readonly cycle?: boolean;
  /** Names of the unit's nodes, only to draw them inside the shape. */
  readonly nodeNames: readonly string[];
  /** What the rule can require inside this unit: its nodes. */
  readonly items: readonly RequirementItem[];
  /** Ids from the top-level unit down to this one, itself included: used by the filters. */
  readonly pathIds?: readonly string[];
}

/** What the canvas draws for one owner, or `null` when the owner is not in the roadmap. */
export interface RequirementCanvas {
  readonly ownerName: string;
  readonly units: readonly RequirementUnit[];
  /** Owner unit, when the owner is a node. */
  readonly ownerUnitId?: string;
}

/**
 * Why the canvas refuses to mark a target: it is the owner itself, it belongs to the owner unit, it
 * holds the owner or lives inside it, it is an optional node or it would close a cycle. `undefined`
 * means the rule may name it.
 */
export type RequirementBlockReason =
  'self' | 'ownUnit' | 'ancestor' | 'descendant' | 'optional' | 'cycle';

/** What the canvas needs to know of a target to decide whether the rule may name it. */
export interface RequirementTarget {
  /** It may be a prerequisite, according to the same rules the canvas draws. */
  readonly eligible: boolean;
  /** It is the owner itself. */
  readonly self: boolean;
  /** It is an optional node, or a node inside the unit being configured. */
  readonly optional?: boolean;
  readonly ownUnit?: boolean;
  /** It holds the owner: a node cannot require its unit, nor a unit the one that contains it. */
  readonly ancestor?: boolean;
  /** It lives inside the owner: a unit cannot require a node or a zone of its own. */
  readonly descendant?: boolean;
  /** It already leads to the owner, so requiring it would leave both closed. */
  readonly cycle?: boolean;
}

/**
 * Whether the rule may name the target, and why not when it cannot. Both the picker canvas and
 * the page use it, so the dimming, the refused click and the explanation never disagree.
 */
export function requirementBlockReason(
  target: RequirementTarget,
): RequirementBlockReason | undefined {
  if (target.self) return 'self';
  if (target.ownUnit) return 'ownUnit';
  if (target.ancestor) return 'ancestor';
  if (target.descendant) return 'descendant';
  if (target.optional || !target.eligible) return 'optional';
  if (target.cycle) return 'cycle';
  return undefined;
}

/**
 * Whether naming `candidateId` as a prerequisite of the owner would close a cycle, mixing nodes
 * and units in one graph. It follows the existing `REQUIRES` edges: the saved rules (nodes and
 * units, with the type of every leaf) and the flat node connections. The picker uses it to refuse
 * the element before saving; the backend is still the one that decides.
 */
export function requirementClosesCycle(
  sections: readonly Section[],
  connections: readonly Connection[],
  owner: RequirementOwner,
  ownerId: string,
  candidateId: string,
): boolean {
  const key = (type: RuleElementType, id: string): string => `${type}:${id}`;
  const ownerKey = key(owner === 'section' ? 'SECTION' : 'NODE', ownerId);
  // A unit and a node are different elements even if their ids look alike: detect the candidate
  // kind from the roadmap so a node rule can safely name a whole unit and vice versa.
  const units = withSubsections(sections);
  const candidateType: RuleElementType = units.some(section => section.id === candidateId)
    ? 'SECTION'
    : 'NODE';
  const start = key(candidateType, candidateId);
  const dependencies = new Map<string, Set<string>>();
  const add = (from: string, to: string): void => {
    const known = dependencies.get(from) ?? new Set<string>();
    known.add(to);
    dependencies.set(from, known);
  };
  for (const connection of connections) {
    add(key('NODE', connection.nodeDestinationId), key('NODE', connection.nodeOriginId));
  }
  for (const section of units) {
    const unitRule = section.rule && needsRuleTree(section.rule) ? section.rule : undefined;
    if (unitRule) {
      for (const leaf of ruleLeafRefs(unitRule)) {
        add(key('SECTION', section.id), key(leaf.elementType ?? 'SECTION', leaf.elementId));
      }
    }
    for (const prerequisiteId of section.prerequisiteSectionIds ?? []) {
      add(key('SECTION', section.id), key('SECTION', prerequisiteId));
    }
    for (const node of section.activities.filter(isEditableActivity)) {
      const nodeRule = node.rule && needsRuleTree(node.rule) ? node.rule : undefined;
      if (nodeRule) {
        for (const leaf of ruleLeafRefs(nodeRule)) {
          add(key('NODE', node.id), key(leaf.elementType ?? 'NODE', leaf.elementId));
        }
      }
    }
  }
  const visited = new Set<string>();
  const pending = [start];
  while (pending.length > 0) {
    const current = pending.pop()!;
    if (current === ownerKey) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    dependencies.get(current)?.forEach(next => pending.push(next));
  }
  return false;
}

/** Whether the rule may name the target: anything of the roadmap but the owner and its own unit. */
export function isRequirementSelectable(target: RequirementTarget): boolean {
  return requirementBlockReason(target) === undefined;
}

/**
 * Builds the canvas of a node or a unit. Both see the whole roadmap: a node may require its own
 * unit's other nodes, and any unit or node of any other unit, before or after. What is refused is
 * the owner itself, whatever holds it, whatever it holds, and optional nodes; they are offered but
 * never selectable, with the reason in words.
 */
export function requirementCanvasOf(
  sections: readonly Section[],
  owner: RequirementOwner,
  ownerId: string,
): RequirementCanvas | null {
  const tree = sections;
  const flat = withSubsections(tree);
  const pathOf = (sectionId: string): string[] => {
    const path = sectionPath(tree, sectionId).map(step => step.id);
    // A section the tree does not nest (a flat snapshot) still filters as itself.
    return path.length > 0 ? path : [sectionId];
  };
  const itemsOf = (section: Section, insideOwner: boolean): RequirementItem[] =>
    section.activities.filter(isEditableActivity).map((node, position) => ({
      id: node.id,
      name: node.name,
      eligible: !insideOwner && node.isMandatory,
      self: owner === 'node' && node.id === ownerId,
      optional: !node.isMandatory,
      ownUnit: owner === 'section' && insideOwner,
      index: position,
    }));
  if (owner === 'section') {
    const index = flat.findIndex(section => section.id === ownerId);
    if (index < 0) return null;
    const ownerPath = pathOf(ownerId);
    return {
      ownerName: flat[index].name,
      units: flat.map((section, order) => {
        const path = pathOf(section.id);
        const self = section.id === ownerId;
        // The owner cannot require what holds it (an ancestor) nor what it holds (a descendant),
        // in either direction: it would wait for itself.
        const ancestor = !self && ownerPath.includes(section.id);
        const descendant = !self && path.includes(ownerId);
        const insideOwner = self || descendant;
        return {
          id: section.id,
          name: section.name,
          order,
          eligible: !insideOwner && !ancestor,
          self,
          ancestor,
          descendant,
          nodeNames: section.activities.filter(isEditableActivity).map(node => node.name),
          items: itemsOf(section, insideOwner),
          pathIds: path,
        };
      }),
    };
  }
  for (const section of flat) {
    const nodes = section.activities.filter(isEditableActivity);
    const index = nodes.findIndex(node => node.id === ownerId);
    if (index < 0) continue;
    const ownerUnitId = section.id;
    const ownerPath = pathOf(ownerUnitId);
    return {
      ownerName: nodes[index].name,
      ownerUnitId,
      units: flat.map((unit, order) => {
        const self = unit.id === ownerUnitId;
        // A node cannot require its unit, nor a unit that contains it: that would include itself.
        const ancestor = !self && ownerPath.includes(unit.id);
        return {
          id: unit.id,
          name: unit.name,
          order,
          eligible: !self && !ancestor,
          self,
          ancestor,
          nodeNames: unit.activities.filter(isEditableActivity).map(node => node.name),
          items: itemsOf(unit, false),
          pathIds: pathOf(unit.id),
        };
      }),
    };
  }
  return null;
}

/** The items of a canvas in course order, the owner included: used to look names and positions up. */
export function requirementItemsOf(canvas: RequirementCanvas): RequirementItem[] {
  return canvas.units.flatMap(unit => unit.items);
}

/** Dictionary keys the summary needs; the caller translates them. */
export interface RequirementWords {
  readonly and: string;
  readonly or: string;
  /** Text of a group minimum, e.g. `200 XP`. */
  readonly xp: (minXp: number) => string;
}

// ---------------------------------------------------------------------------------------------
// Draft: what the teacher is building before saving. It mirrors the rule tree the backend takes,
// with the minimum XP still as typed so an invalid one never reaches the rule.
// ---------------------------------------------------------------------------------------------

/** A node or unit required: a leaf of the draft. */
export interface RequirementLeafDraft {
  readonly kind: 'leaf';
  readonly itemId: string;
}

/** A group of the draft: its own AND / OR, its own minimum XP and its operands. */
export interface RequirementGroupDraft {
  readonly kind: 'group';
  readonly id: number;
  readonly op: PrerequisiteMode;
  /** Minimum XP still as typed; empty means none. */
  readonly minXpText: string;
  readonly operands: readonly RequirementDraftNode[];
}

export type RequirementDraftNode = RequirementLeafDraft | RequirementGroupDraft;

/** Root of the draft: the group the backend receives, `id` 0 and never removable. */
export interface RequirementDraft {
  readonly op: PrerequisiteMode;
  readonly minXpText: string;
  readonly operands: readonly RequirementDraftNode[];
}

/** Points to something of the draft that is marked, so a new group can wrap it. */
export type RequirementRef =
  | { readonly kind: 'leaf'; readonly itemId: string }
  | { readonly kind: 'group'; readonly groupId: number };

export function emptyRequirementDraft(): RequirementDraft {
  return { op: 'AND', minXpText: '', operands: [] };
}

export function requirementLeaf(itemId: string): RequirementLeafDraft {
  return { kind: 'leaf', itemId };
}

/** Every leaf of the draft, once each, in the order it appears. */
export function draftLeafIds(draft: RequirementDraft): string[] {
  const found: string[] = [];
  const visit = (node: RequirementDraftNode): void => {
    if (node.kind === 'leaf') {
      if (!found.includes(node.itemId)) found.push(node.itemId);
    } else {
      node.operands.forEach(visit);
    }
  };
  draft.operands.forEach(visit);
  return found;
}

/** Whether the draft already requires the element, in the root or inside a group. */
export function draftHasLeaf(draft: RequirementDraft, itemId: string): boolean {
  return draftLeafIds(draft).includes(itemId);
}

/** Adds an element to the root when it is not required yet. */
export function addDraftLeaf(draft: RequirementDraft, itemId: string): RequirementDraft {
  if (draftHasLeaf(draft, itemId)) return draft;
  return { ...draft, operands: [...draft.operands, requirementLeaf(itemId)] };
}

/**
 * Removes an element wherever it is. A group left with nothing goes too, so an empty group never
 * reaches the backend.
 */
export function removeDraftLeaf(draft: RequirementDraft, itemId: string): RequirementDraft {
  const prune = (node: RequirementDraftNode): RequirementDraftNode | null => {
    if (node.kind === 'leaf') return node.itemId === itemId ? null : node;
    const operands = node.operands
      .map(prune)
      .filter((operand): operand is RequirementDraftNode => operand !== null);
    return operands.length === 0 ? null : { ...node, operands };
  };
  return {
    ...draft,
    operands: draft.operands
      .map(prune)
      .filter((operand): operand is RequirementDraftNode => operand !== null),
  };
}

/** Marks or unmarks an element: what the canvas does on a click. */
export function toggleDraftLeaf(draft: RequirementDraft, itemId: string): RequirementDraft {
  return draftHasLeaf(draft, itemId) ? removeDraftLeaf(draft, itemId) : addDraftLeaf(draft, itemId);
}

/** The highest group id in use, so the next group can be numbered after it. */
export function lastGroupId(draft: RequirementDraft): number {
  let max = 0;
  const visit = (node: RequirementDraftNode): void => {
    if (node.kind !== 'group') return;
    max = Math.max(max, node.id);
    node.operands.forEach(visit);
  };
  draft.operands.forEach(visit);
  return max;
}

/** A group of the draft with its place in the tree, for the group list. */
export interface RequirementGroupView {
  /** 0 for the root; every other group carries its own id. */
  readonly id: number;
  readonly op: PrerequisiteMode;
  readonly minXpText: string;
  readonly depth: number;
  readonly leaves: readonly { readonly id: string; readonly name: string }[];
  readonly groups: readonly { readonly id: number; readonly label: string }[];
}

/**
 * The root and every group below it, depth first, flattened so the template can list them with an
 * indentation. Groups are shown by reference inside their parent (`Grupo 2`), never repeated.
 */
export function requirementGroupViews(
  draft: RequirementDraft,
  nameOf: (itemId: string) => string,
  labelOf: (groupId: number) => string,
): RequirementGroupView[] {
  const views: RequirementGroupView[] = [];
  const visit = (
    op: PrerequisiteMode,
    minXpText: string,
    operands: readonly RequirementDraftNode[],
    id: number,
    depth: number,
  ): void => {
    views.push({
      id,
      op,
      minXpText,
      depth,
      leaves: operands
        .filter((operand): operand is RequirementLeafDraft => operand.kind === 'leaf')
        .map(operand => ({ id: operand.itemId, name: nameOf(operand.itemId) })),
      groups: operands
        .filter((operand): operand is RequirementGroupDraft => operand.kind === 'group')
        .map(operand => ({ id: operand.id, label: labelOf(operand.id) })),
    });
    operands.forEach(operand => {
      if (operand.kind === 'group')
        visit(operand.op, operand.minXpText, operand.operands, operand.id, depth + 1);
    });
  };
  visit(draft.op, draft.minXpText, draft.operands, 0, 0);
  return views;
}

/**
 * Wraps what is marked in a new group with the given operator. What a marked group contains is
 * not taken apart again: the whole group moves, so a group inside another one nests the way the
 * teacher sees it. Returns the draft unchanged when nothing is marked.
 */
export function groupMarkedOperands(
  draft: RequirementDraft,
  refs: readonly RequirementRef[],
  op: PrerequisiteMode,
  groupId: number,
): RequirementDraft {
  const leafIds = new Set(refs.filter(ref => ref.kind === 'leaf').map(ref => ref.itemId));
  const groupIds = new Set(refs.filter(ref => ref.kind === 'group').map(ref => ref.groupId));
  if (leafIds.size === 0 && groupIds.size === 0) return draft;
  const moved: RequirementDraftNode[] = [];

  const partition = (operands: readonly RequirementDraftNode[]): RequirementDraftNode[] =>
    operands.flatMap<RequirementDraftNode>(operand => {
      if (operand.kind === 'leaf') {
        if (!leafIds.has(operand.itemId)) return [operand];
        moved.push(operand);
        return [];
      }
      if (groupIds.has(operand.id)) {
        moved.push(operand);
        return [];
      }
      const kept = partition(operand.operands);
      return kept.length === 0 ? [] : [{ ...operand, operands: kept }];
    });

  const operands = partition(draft.operands);
  if (moved.length === 0) return draft;
  return {
    ...draft,
    operands: [...operands, { kind: 'group', id: groupId, op, minXpText: '', operands: moved }],
  };
}

/** Removes a group, leaving its operands where it was, so nothing the teacher chose is lost. */
export function dissolveDraftGroup(draft: RequirementDraft, groupId: number): RequirementDraft {
  const visit = (node: RequirementDraftNode): RequirementDraftNode[] => {
    if (node.kind === 'leaf') return [node];
    if (node.id === groupId) return [...node.operands];
    return [{ ...node, operands: node.operands.flatMap(visit) }];
  };
  return { ...draft, operands: draft.operands.flatMap(visit) };
}

/** Groups available to wrap: every group but the root. */
export function draftGroupIds(draft: RequirementDraft): number[] {
  const ids: number[] = [];
  const visit = (node: RequirementDraftNode): void => {
    if (node.kind !== 'group') return;
    ids.push(node.id);
    node.operands.forEach(visit);
  };
  draft.operands.forEach(visit);
  return ids;
}

/** Sets the operator of the root (0) or of one of its groups. */
export function setDraftOp(
  draft: RequirementDraft,
  groupId: number,
  op: PrerequisiteMode,
): RequirementDraft {
  if (groupId === 0) return { ...draft, op };
  const visit = (node: RequirementDraftNode): RequirementDraftNode => {
    if (node.kind === 'leaf') return node;
    return {
      ...node,
      op: node.id === groupId ? op : node.op,
      operands: node.operands.map(visit),
    };
  };
  return { ...draft, operands: draft.operands.map(visit) };
}

/** Types the minimum XP of the root (0) or of a group; parsing happens when the rule is built. */
export function setDraftMinXp(
  draft: RequirementDraft,
  groupId: number,
  minXpText: string,
): RequirementDraft {
  if (groupId === 0) return { ...draft, minXpText };
  const visit = (node: RequirementDraftNode): RequirementDraftNode => {
    if (node.kind === 'leaf') return node;
    return {
      ...node,
      minXpText: node.id === groupId ? minXpText : node.minXpText,
      operands: node.operands.map(visit),
    };
  };
  return { ...draft, operands: draft.operands.map(visit) };
}

/**
 * Groups whose minimum XP is typed but is not a whole number of zero or more; empty means none
 * and is fine. Saving waits until they are fixed or cleared.
 */
export function invalidMinXpGroupIds(draft: RequirementDraft): number[] {
  const invalid: number[] = [];
  const check = (id: number, text: string): void => {
    const typed = parseMinXp(text);
    if (typed !== undefined && !isValidMinXp(typed)) invalid.push(id);
  };
  check(0, draft.minXpText);
  draft.operands.forEach(function visit(node: RequirementDraftNode): void {
    if (node.kind !== 'group') return;
    check(node.id, node.minXpText);
    node.operands.forEach(visit);
  });
  return invalid;
}

/** The minimum XP of a group as typed, or undefined when it is empty or invalid. */
function draftMinXp(text: string): number | undefined {
  const typed = parseMinXp(text);
  return typed !== undefined && isValidMinXp(typed) ? typed : undefined;
}

/**
 * The rule the backend receives: leaves sorted by `orderOf` (course order), a group with a single
 * operand as `AND` (there is nothing to combine) and every typed minimum XP. Groups the teacher
 * left empty never exist here: they are dropped instead of being sent.
 */
export function draftToRule(
  draft: RequirementDraft,
  orderOf: (itemId: string) => number = () => 0,
  typeOf: (itemId: string) => RuleElementType | undefined = () => undefined,
): RuleGroup {
  const build = (operands: readonly RequirementDraftNode[]): RuleNode[] => {
    const nodes = operands.flatMap<RuleNode>(operand =>
      operand.kind === 'leaf'
        ? [
            {
              elementId: operand.itemId,
              ...(typeOf(operand.itemId) ? { elementType: typeOf(operand.itemId) } : {}),
            },
          ]
        : [
            groupOf(
              operand.op,
              build(operand.operands),
              draftMinXp(operand.minXpText),
              operand.operands.length,
            ),
          ],
    );
    return nodes.sort((a, b) => {
      const left = isRuleGroup(a) ? Number.MAX_SAFE_INTEGER : orderOf(a.elementId);
      const right = isRuleGroup(b) ? Number.MAX_SAFE_INTEGER : orderOf(b.elementId);
      return left - right;
    });
  };
  const operands = build(draft.operands).filter(
    operand => !isRuleGroup(operand) || operand.operands.length > 0,
  );
  return groupOf(draft.op, operands, draftMinXp(draft.minXpText), operands.length);
}

/** A group with its minimum; a single operand keeps `AND`, since there is nothing to combine. */
function groupOf(
  op: PrerequisiteMode,
  operands: RuleNode[],
  minXp: number | undefined,
  count: number,
): RuleGroup {
  const chosen = count >= 2 ? op : 'AND';
  return minXp === undefined ? { op: chosen, operands } : { op: chosen, operands, minXp };
}

/**
 * Reads a saved rule into the draft. Leaves the rule names but the canvas does not know are
 * dropped and reported in `dropped`, so the screen can warn before saving something different.
 */
export function draftFromRule(
  rule: RuleGroup,
  known: ReadonlySet<string>,
): { draft: RequirementDraft; dropped: string[] } {
  const dropped: string[] = [];
  let nextId = 0;
  const build = (operands: readonly RuleNode[]): RequirementDraftNode[] =>
    operands.flatMap<RequirementDraftNode>(operand => {
      if (!isRuleGroup(operand)) {
        if (!known.has(operand.elementId)) {
          dropped.push(operand.elementId);
          return [];
        }
        return [requirementLeaf(operand.elementId)];
      }
      const children = build(operand.operands);
      if (children.length === 0) return [];
      nextId += 1;
      return [
        {
          kind: 'group',
          id: nextId,
          op: operand.op,
          minXpText: operand.minXp === undefined ? '' : String(operand.minXp),
          operands: children,
        },
      ];
    });
  const operands = build(rule.operands);
  return {
    draft: {
      op: rule.op,
      minXpText: rule.minXp === undefined ? '' : String(rule.minXp),
      operands,
    },
    dropped,
  };
}

/**
 * The rule in words, as the screen shows it: `A y (B o C) · 200 XP`. A group inside another one
 * goes in parentheses; its minimum follows it, since it is one more condition of that group.
 * Returns an empty string when nothing is required.
 */
export function requirementSummary(
  draft: RequirementDraft,
  nameOf: (itemId: string) => string,
  words: RequirementWords,
): string {
  const render = (node: RequirementDraftNode, depth: number): string => {
    if (node.kind === 'leaf') return nameOf(node.itemId);
    const parts = node.operands.map(operand => render(operand, depth + 1));
    const joined = parts.join(` ${node.op === 'OR' ? words.or : words.and} `);
    const text = depth > 0 && parts.length > 1 ? `(${joined})` : joined;
    const xp = draftMinXp(node.minXpText);
    return xp === undefined ? text : `${text} · ${words.xp(xp)}`;
  };
  const parts = draft.operands.map(operand => render(operand, 1));
  if (parts.length === 0) {
    const xp = draftMinXp(draft.minXpText);
    return xp === undefined ? '' : words.xp(xp);
  }
  const joined = parts.join(` ${draft.op === 'OR' ? words.or : words.and} `);
  const xp = draftMinXp(draft.minXpText);
  return xp === undefined ? joined : `${joined} · ${words.xp(xp)}`;
}

/**
 * A `returnUrl` the screen may send the teacher back to: an app path, never another site. A
 * protocol-relative address (`//evil.test`) is rejected too.
 */
export function isInternalUrl(value: string | null | undefined): value is string {
  return !!value && value.startsWith('/') && !value.startsWith('//');
}

/**
 * Path of the requirements picker of a node or a unit, carrying the screen it must come back to.
 * `returnUrl` is encoded, so the picker reads it whole and never navigates off the app.
 */
export function requirementPickerPath(
  courseCohortId: string,
  owner: RequirementOwner,
  ownerId: string,
  returnUrl: string,
): string {
  return (
    `/roadmap/teacher/course/${courseCohortId}/requirements` +
    `?owner=${owner}&id=${ownerId}&returnUrl=${encodeURIComponent(returnUrl)}`
  );
}
