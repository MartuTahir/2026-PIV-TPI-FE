import type {
  PrerequisiteMode,
  RuleGroup,
  RuleNode,
  Section,
} from '../data-access/roadmap/roadmap.models';
import { isEditableActivity, withSubsections } from '../data-access/roadmap/roadmap.models';
import { isRuleGroup, isValidMinXp, parseMinXp } from './rule-tree';

/**
 * What the requirements picker edits: the prerequisites of a node (the nodes above it in its own
 * unit) or of a unit (the units before it in the course). The order is strict — only an element
 * with a lower index can be a prerequisite — and the backend does not enforce it, so the screen
 * does: {@link requirementCanvasOf} offers nothing that comes later, and {@link RequirementItem}
 * says whether it can be picked.
 */
export type RequirementOwner = 'node' | 'section';

/** A node of the canvas: one prerequisite the rule can name. */
export interface RequirementItem {
  readonly id: string;
  readonly name: string;
  /** It comes before the owner, so it can be a prerequisite. */
  readonly eligible: boolean;
  /** The owner itself: shown to place it, never selectable. */
  readonly self: boolean;
  /** 0-based position among the items of its unit, used to keep the rule in course order. */
  readonly index: number;
}

/** A unit of the canvas: a big shape with its nodes inside. */
export interface RequirementUnit {
  readonly id: string;
  readonly name: string;
  readonly order: number;
  /** The unit comes before the owner unit, so a unit rule can require it. */
  readonly eligible: boolean;
  /** The unit of the owner itself: drawn to place the teacher, never selectable. */
  readonly self: boolean;
  /** Names of the unit's nodes, only to draw them inside the shape. */
  readonly nodeNames: readonly string[];
  /** What the rule can require inside this unit: only a node owner has targets. */
  readonly items: readonly RequirementItem[];
}

/** What the canvas draws for one owner, or `null` when the owner is not in the roadmap. */
export interface RequirementCanvas {
  readonly ownerName: string;
  readonly units: readonly RequirementUnit[];
  /** Owner unit, when the owner is a node: the only unit with selectable nodes. */
  readonly ownerUnitId?: string;
}

/**
 * Why the canvas refuses to mark a target: it is the owner itself, or it comes after it and the
 * order is strict. `undefined` means the rule may name it.
 */
export type RequirementBlockReason = 'self' | 'later';

/** What the canvas needs to know of a target to decide whether the rule may name it. */
export interface RequirementTarget {
  /** It comes before the owner, so it can be a prerequisite. */
  readonly eligible: boolean;
  /** It is the owner itself. */
  readonly self: boolean;
}

/**
 * Whether the rule may name the target, and why not when it cannot. Both the picker canvas and
 * the page use it, so the dimming, the refused click and the explanation never disagree.
 */
export function requirementBlockReason(
  target: RequirementTarget,
): RequirementBlockReason | undefined {
  if (target.self) return 'self';
  return target.eligible ? undefined : 'later';
}

/** Whether the rule may name the target: only what comes before the owner and is not itself. */
export function isRequirementSelectable(target: RequirementTarget): boolean {
  return requirementBlockReason(target) === undefined;
}

/**
 * Builds the canvas of a node or a unit. A node sees its own unit, with every node marked as
 * eligible or not; a unit sees the whole course, with the units before it eligible. Nothing after
 * the owner and the owner itself are ever offered as a prerequisite.
 */
export function requirementCanvasOf(
  sections: readonly Section[],
  owner: RequirementOwner,
  ownerId: string,
): RequirementCanvas | null {
  sections = withSubsections(sections);
  if (owner === 'section') {
    const index = sections.findIndex(section => section.id === ownerId);
    if (index < 0) return null;
    return {
      ownerName: sections[index].name,
      units: sections.map((section, order) => ({
        id: section.id,
        name: section.name,
        order,
        eligible: order < index,
        self: order === index,
        nodeNames: section.activities.filter(isEditableActivity).map(node => node.name),
        items: [],
      })),
    };
  }
  for (const section of sections) {
    const nodes = section.activities.filter(isEditableActivity);
    const index = nodes.findIndex(node => node.id === ownerId);
    if (index < 0) continue;
    return {
      ownerName: nodes[index].name,
      ownerUnitId: section.id,
      units: [
        {
          id: section.id,
          name: section.name,
          order: 0,
          eligible: false,
          self: true,
          nodeNames: nodes.map(node => node.name),
          items: nodes.map((node, position) => ({
            id: node.id,
            name: node.name,
            eligible: position < index,
            self: position === index,
            index: position,
          })),
        },
      ],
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
): RuleGroup {
  const build = (operands: readonly RequirementDraftNode[]): RuleNode[] => {
    const nodes = operands.flatMap<RuleNode>(operand =>
      operand.kind === 'leaf'
        ? [{ elementId: operand.itemId }]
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
