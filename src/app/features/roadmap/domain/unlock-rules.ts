import type {
  Activity,
  Connection,
  NodeBlockReason,
  PrerequisiteMode,
  Progress,
  Roadmap,
  Section,
} from '../data-access/roadmap/roadmap.models';
import {
  isEditableActivity,
  prerequisiteModeOf,
  sectionPath,
  unitWithZoneNodes,
  withSubsections,
} from '../data-access/roadmap/roadmap.models';
import { combinedRuleOf, flatRule, ruleLeaves } from './rule-tree';
import { missingRuleOf } from './missing-rule';

/**
 * Nodes above `nodeId` in its own unit. Only they can be its prerequisites: node rules live inside
 * a unit (the order between units is a rule of the units, not of their nodes), never point forward
 * and can never close a cycle. Empty for the first node of a unit and for an unknown node.
 */
export function nodesBefore(sections: Section[], nodeId: string): Activity[] {
  for (const section of withSubsections(sections)) {
    const editable = section.activities.filter(isEditableActivity);
    const index = editable.findIndex(activity => activity.id === nodeId);
    if (index >= 0) return editable.slice(0, index);
  }
  return [];
}

/** Unit that owns the node, or undefined when no unit has it. */
function unitOfNode(sections: Section[], nodeId: string): Section | undefined {
  return withSubsections(sections).find(section =>
    section.activities.some(activity => activity.id === nodeId),
  );
}

/** Something a rule can require: a node or a unit, with what to show under its name. */
export interface RuleCandidate {
  readonly id: string;
  readonly name: string;
  readonly detail?: string;
  /** Requiring it would close a cycle. */
  readonly blocked: boolean;
  /**
   * A saved prerequisite that no longer comes before the node (one of them was moved). It cannot
   * be required anymore, but it stays enabled so the teacher can take it out of the rule.
   */
  readonly misplaced?: boolean;
}

/**
 * What the rule of a node can require: the nodes above it in its unit, plus any prerequisite saved
 * before (so it can be removed). A node that would close a cycle comes blocked unless saved. A saved
 * one that no longer comes before the node comes `misplaced`: a rule can only look backwards, so it
 * is flagged, but never blocked, since a blocked one could not be taken out of the rule.
 */
export function nodeRuleCandidates(
  sections: Section[],
  connections: Connection[],
  nodeId: string,
): RuleCandidate[] {
  const beforeList = nodesBefore(sections, nodeId);
  const before = new Set(beforeList.map(node => node.id));
  const editableConnections = connectionsWithoutBoundary(sections, connections);
  const saved = new Set(prerequisitesOf(editableConnections, nodeId));
  const blocked = nodesThatWouldCloseCycle(editableConnections, nodeId);
  const editedUnitId = unitOfNode(sections, nodeId)?.id;
  // `nodesBefore` is exactly what sits above the node, so its length is the node's own position.
  const editedIndex = beforeList.length;
  return withSubsections(sections).flatMap(section => {
    // Only the node's own unit has an order to compare: a prerequisite saved in another unit keeps
    // its own position there, so this one never judges it.
    const sameUnit = section.id === editedUnitId;
    const editable = section.activities.filter(isEditableActivity);
    return editable
      .filter(node => before.has(node.id) || saved.has(node.id))
      .map(node => {
        const index = editable.findIndex(activity => activity.id === node.id);
        return {
          id: node.id,
          name: node.name,
          detail: section.name,
          blocked: blocked.has(node.id) && !saved.has(node.id),
          misplaced: sameUnit && index >= editedIndex,
        };
      });
  });
}

/**
 * Connections without the ones touching a boundary node. The system wires START and END to the
 * unit, so they are never a prerequisite the teacher can pick or the student has to satisfy.
 */
export function connectionsWithoutBoundary(
  sections: readonly Section[],
  connections: readonly Connection[],
): Connection[] {
  const boundary = new Set(
    withSubsections(sections).flatMap(section =>
      section.activities.filter(activity => !isEditableActivity(activity)).map(node => node.id),
    ),
  );
  return connections.filter(
    connection =>
      !boundary.has(connection.nodeOriginId) && !boundary.has(connection.nodeDestinationId),
  );
}

/** Uses the roadmap connections without the boundary wiring, so a system edge never blocks a node. */
function nodeConnectionsOf(roadmap: Pick<Roadmap, 'sections' | 'connections'>): Connection[] {
  return connectionsWithoutBoundary(roadmap.sections, roadmap.connections);
}

/**
 * What the rule of a unit or of a zone can require: the units and zones before it in the course
 * (each section followed by its zones, at any depth, T-58.3), plus any one saved before (so it can
 * be removed, marked `misplaced`). Requiring a later one never makes sense, so it is not offered. A
 * zone never offers a section that holds it, nor a section the zones inside it: one waiting for the
 * other would lock both. A zone reads with its path, "Unit › Zone › Inner zone", so two zones with
 * the same name in different places are told apart.
 */
export function unitRuleCandidates(sections: Section[], sectionId: string): RuleCandidate[] {
  const all = withSubsections(sections);
  const index = all.findIndex(section => section.id === sectionId);
  if (index < 0) return [];
  const own = all[index];
  const ancestors = new Set(sectionPath(sections, sectionId).map(section => section.id));
  const inside = new Set(withSubsections(own.subsections ?? []).map(section => section.id));
  const saved = new Set(own.prerequisiteSectionIds ?? []);
  return all
    .map((section, i) => ({ section, i }))
    .filter(
      ({ section, i }) =>
        (i < index || saved.has(section.id)) &&
        !ancestors.has(section.id) &&
        !inside.has(section.id),
    )
    .map(({ section, i }) => ({
      id: section.id,
      name: sectionPath(sections, section.id)
        .map(step => step.name)
        .join(' › '),
      blocked: false,
      misplaced: i > index,
    }));
}

/** Node right above `nodeId` in its unit: the one it requires by default. Undefined for the first. */
export function previousInUnit(section: Section, nodeId: string): Activity | undefined {
  const index = section.activities.findIndex(activity => activity.id === nodeId);
  return index > 0 ? section.activities[index - 1] : undefined;
}

/** Current prerequisites of a node: the origins of the edges that point to it. */
export function prerequisitesOf(connections: readonly Connection[], nodeId: string): string[] {
  return connections.filter(c => c.nodeDestinationId === nodeId).map(c => c.nodeOriginId);
}

/**
 * Prerequisites a move leaves pointing forward: moving `movedId` before/after `targetId` (as
 * `reorderActivity` does) breaks every edge of the moved node whose origin no longer sits above its
 * destination. Edges between other nodes keep their direction, and edges to another unit are not
 * judged. An edge of the moved node that already pointed forward before the move goes too, on
 * purpose: it can never unlock, and the teacher just touched that node. Maps each destination node
 * to the origins to unlink; empty when nothing breaks. A grouped rule (HU-59) keeps its
 * prerequisites in `node.rule`, so they are read from there.
 */
export function prerequisitesBrokenByMove(
  activities: readonly Activity[],
  connections: readonly Connection[],
  movedId: string,
  targetId: string,
  before: boolean,
): Map<string, string[]> {
  const order = activities.filter(activity => activity.id !== movedId).map(activity => activity.id);
  const at = order.indexOf(targetId);
  if (at < 0 || !activities.some(activity => activity.id === movedId)) return new Map();
  order.splice(before ? at : at + 1, 0, movedId);
  const broken = new Map<string, string[]>();
  for (const node of activities) {
    const grouped = combinedRuleOf(node);
    const origins = grouped ? ruleLeaves(grouped) : prerequisitesOf(connections, node.id);
    const gone = origins.filter(
      origin =>
        (origin === movedId || node.id === movedId) &&
        order.includes(origin) &&
        order.indexOf(origin) >= order.indexOf(node.id),
    );
    if (gone.length > 0) broken.set(node.id, gone);
  }
  return broken;
}

/**
 * Default rules a move re-derives. A new node requires the node right above it (`addActivityAt`),
 * so a node whose rule is still that default (a flat rule naming only the node above, or no rule
 * when it was first) follows the order: after the move it requires its new node above, or nothing
 * when it ends up first. Any other rule was written by the teacher and is left to
 * {@link prerequisitesBrokenByMove}. Boundary nodes neither anchor nor receive a default. Maps each
 * node whose default changes to its new prerequisites, in the new order from the top, which is the
 * order to save them in so no step closes a cycle; empty when nothing changes.
 */
export function defaultPrerequisitesAfterMove(
  activities: readonly Activity[],
  connections: readonly Connection[],
  movedId: string,
  targetId: string,
  before: boolean,
): Map<string, string[]> {
  const editable = activities.filter(isEditableActivity);
  const order = editable.filter(activity => activity.id !== movedId);
  const at = order.findIndex(activity => activity.id === targetId);
  const moved = editable.find(activity => activity.id === movedId);
  if (at < 0 || !moved) return new Map();
  order.splice(before ? at : at + 1, 0, moved);
  const defaults = new Map<string, string[]>();
  order.forEach((node, newIndex) => {
    const above = editable[editable.indexOf(node) - 1]?.id;
    const newAbove = order[newIndex - 1]?.id;
    if (above === newAbove || combinedRuleOf(node)) return;
    const current = prerequisitesOf(connections, node.id);
    const isDefault = above ? current.length === 1 && current[0] === above : current.length === 0;
    if (isDefault) defaults.set(node.id, newAbove ? [newAbove] : []);
  });
  return defaults;
}

/**
 * Nodes that cannot be prerequisites of `nodeId` because the edge would close a cycle: the node
 * itself and every node it already leads to. Same rule the backend enforces with 409
 * `node.prerequisite-cycle` (HU-13, CA2) — here it is only preventive feedback in the form.
 */
export function nodesThatWouldCloseCycle(connections: Connection[], nodeId: string): Set<string> {
  const reached = new Set<string>([nodeId]);
  const stack = [nodeId];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const c of connections) {
      if (c.nodeOriginId === current && !reached.has(c.nodeDestinationId)) {
        reached.add(c.nodeDestinationId);
        stack.push(c.nodeDestinationId);
      }
    }
  }
  return reached;
}

/**
 * Warnings of the HU-13 rule "first unit without prerequisites" (the student's way in). The
 * backend does not enforce it, so the form only warns and never blocks:
 * - `first-node`: the very first node of the roadmap gets any prerequisite;
 * - `first-unit-depends-on-other-unit`: a node of the first unit requires a node of another unit.
 */
export type FirstUnitWarning = 'first-node' | 'first-unit-depends-on-other-unit';

export function firstUnitWarnings(
  sections: Section[],
  nodeId: string,
  prerequisiteIds: string[],
): FirstUnitWarning[] {
  const firstUnit = sections[0];
  if (!firstUnit || prerequisiteIds.length === 0) return [];
  const editable = firstUnit.activities.filter(isEditableActivity);
  const firstUnitIds = new Set(editable.map(a => a.id));
  if (!firstUnitIds.has(nodeId)) return [];
  if (editable[0]?.id === nodeId) return ['first-node'];
  return prerequisiteIds.some(id => !firstUnitIds.has(id))
    ? ['first-unit-depends-on-other-unit']
    : [];
}

/** Nodes the student already completed, the only way a prerequisite is satisfied. */
function completedNodeIds(progress: Progress): Set<string> {
  return new Set(
    progress.nodes.filter(node => node.status === 'completed').map(node => node.nodeId),
  );
}

/**
 * The first gate that keeps the student from entering a node, or null when it can be entered.
 * Mirrors the order of the backend's gate: archived course, node switched off by the teacher, no
 * lives (challenges only), or a prerequisite still pending.
 */
function nodeGateReason(
  roadmap: Roadmap,
  activity: Activity,
  progress: Progress,
  completed: ReadonlySet<string>,
): NodeBlockReason | null {
  const isChallenge =
    activity.type === 'theoretical-challenge' || activity.type === 'practical-challenge';
  if (roadmap.archived) return 'course_archived';
  if (activity.available === false) return 'node_unavailable';
  if (isChallenge && progress.currentLives <= 0) return 'no_lives';
  const rule =
    activity.rule ??
    flatRule(
      prerequisiteModeOf(activity),
      prerequisitesOf(nodeConnectionsOf(roadmap), activity.id),
    );
  if (missingRuleOf(rule, id => completed.has(id), progress.xpTotal) !== null) {
    return 'prerequisite_pending';
  }
  return null;
}

/**
 * Why a locked node cannot be entered, for the in-memory adapter (HU-14). A locked node that none
 * of the gates explains (the seed locks later units by order) falls back to a pending prerequisite.
 */
export function blockReasonOf(
  roadmap: Roadmap,
  activity: Activity,
  progress: Progress,
): NodeBlockReason {
  return (
    nodeGateReason(roadmap, activity, progress, completedNodeIds(progress)) ??
    'prerequisite_pending'
  );
}

/**
 * What the student still needs before entering a unit: the units to complete (all or any) and the
 * XP missing to reach the unit's minimum (HU-58, T-58.4); 0 when it has no minimum or it is reached.
 */
export interface UnitLock {
  readonly mode: PrerequisiteMode;
  readonly pendingNames: string[];
  readonly missingXp: number;
}

/**
 * XP the student still lacks for the unit's minimum (`min_xp` of its rule). The backend compares the
 * minimum with the same XP the progress reports (`xp_total`, by the roadmap's XP scope), so this is
 * the gap it locks the unit for.
 */
function missingXpOf(section: Section, progress: Progress): number {
  const minXp = section.rule?.minXp;
  return minXp === undefined ? 0 : Math.max(0, minXp - progress.xpTotal);
}

/**
 * A unit is complete once every mandatory node is passed, the ones of its zones included (HU-58:
 * a unit holds its zones). A zone is complete with its own nodes.
 */
export function unitComplete(unit: Section, completed: ReadonlySet<string>): boolean {
  return unitWithZoneNodes(unit)
    .activities.filter(activity => isEditableActivity(activity) && activity.isMandatory)
    .every(activity => completed.has(activity.id));
}

/** Units and zones of the roadmap once each (HU-58), whether `sections` already lists the zones or not. */
function unitsAndZones(sections: readonly Section[]): Section[] {
  const seen = new Set<string>();
  return withSubsections(sections).filter(section => !seen.has(section.id) && seen.add(section.id));
}

/**
 * What a unit still waits for, derived from its own rules (`prerequisiteSectionIds` and the
 * `min_xp` of its rule) and the progress, or null when the rule is met or the unit has none. `mode`
 * 'AND' needs every required unit complete, 'OR' just one; the minimum XP is needed on top, as the
 * backend evaluates it (units met and no XP missing).
 */
function pendingUnitPrerequisites(
  section: Section,
  sections: readonly Section[],
  progress: Progress,
): UnitLock | null {
  const requiredIds = section.prerequisiteSectionIds ?? [];
  const missingXp = missingXpOf(section, progress);
  const mode = section.prerequisiteMode ?? 'AND';
  if (requiredIds.length === 0) {
    // A unit that only asks for XP (the first one can): locked while the minimum is not reached.
    return missingXp > 0 ? { mode, pendingNames: [], missingXp } : null;
  }
  const completed = completedNodeIds(progress);
  // A unit can require a zone, and a zone a unit or another zone (T-58.3)
  const required = unitsAndZones(sections).filter(candidate => requiredIds.includes(candidate.id));
  const met =
    required.length === requiredIds.length &&
    (mode === 'OR'
      ? required.some(unit => unitComplete(unit, completed))
      : required.every(unit => unitComplete(unit, completed)));
  if (met && missingXp === 0) return null;
  const pending = required.filter(unit => !unitComplete(unit, completed));
  return {
    mode,
    // Units already met leave only the XP to ask for.
    pendingNames: met ? [] : (pending.length > 0 ? pending : required).map(unit => unit.name),
    missingXp,
  };
}

/**
 * Why the student cannot enter a unit yet, or null when they can. The backend also locks the unit
 * by its rules (`unit_prerequisite_pending`), but the front derives it from the unit's own rules
 * and the progress so the lock works even when the backend does not report it. Without progress
 * (a teacher, or not loaded yet) nothing is locked. The names are the required units not complete
 * yet (every mandatory node completed); all of them if none is found.
 */
export function unitLockOf(
  sections: readonly Section[],
  progress: Progress | undefined,
  sectionId: string,
): UnitLock | null {
  // The lock of a zone is asked like the one of a unit (HU-58)
  const section = unitsAndZones(sections).find(candidate => candidate.id === sectionId);
  if (!section || !progress) return null;
  const derived = pendingUnitPrerequisites(section, sections, progress);
  if (derived) return derived;
  const byNode = new Map(progress.nodes.map(node => [node.nodeId, node]));
  const lockedByRules = section.activities
    .filter(isEditableActivity)
    .some(activity => byNode.get(activity.id)?.blockReason === 'unit_prerequisite_pending');
  if (!lockedByRules) return null;
  // The backend still says the unit waits, but its own rules are met: naming the units that are
  // not complete would ask for something the student no longer needs (an OR rule with one unit
  // already complete). The lock stays; only the units to complete are left empty.
  return {
    mode: section.prerequisiteMode ?? 'AND',
    pendingNames: [],
    missingXp: missingXpOf(section, progress),
  };
}

/**
 * Reasons that stop the student from attempting a node but not from entering its unit: without lives
 * they can still read and look around, and a legacy reading lock still lets them walk in. A unit
 * whose nodes are only locked for these is open.
 */
const IN_UNIT_REASONS: ReadonlySet<NodeBlockReason> = new Set(['no_lives', 'content_not_read']);

/** Whether a node locked for this reason can still be reached (only attempting it is blocked). */
export function blocksOnlyTheAttempt(reason: NodeBlockReason | undefined): boolean {
  return reason !== undefined && IN_UNIT_REASONS.has(reason);
}

/**
 * Dictionary key of the message of a locked unit, by the reason `sectionLockState` gives. A pending
 * prerequisite from another unit keeps the generic text; any other reason says itself.
 */
export function unitLockReasonKey(reason: NodeBlockReason): string {
  return reason === 'prerequisite_pending' || reason === 'unknown'
    ? 'worldsPage.unitLocked.generic'
    : `roadmapLabels.blockReason.${reason}`;
}

/** Whether the student can enter a unit and, when they cannot, the reason that explains it. */
export interface SectionLockState {
  readonly locked: boolean;
  readonly reason: NodeBlockReason;
}

/**
 * Whether a unit is locked for the student, derived on the front from the node prerequisite graph,
 * the unit's own rules and the progress (the backend reports no unit-level lock, only a node one).
 * A unit is locked when it has no way in, i.e. its entry prerequisites are not met: its own rules
 * are pending (`prerequisiteSectionIds`), or no node can be entered first because every one is cut
 * off by a prerequisite from another unit or by the same gates the node detail applies. A unit with
 * a node the student can enter first, or an empty one, is not locked. The reason explains the lock.
 *
 * Only editable, visible nodes count as a way in: the start/end boundaries are system bookkeeping
 * (HU-64) and a hidden node is not something the student can enter (T-49.10), so neither may open
 * the unit on its own.
 */
export function sectionLockState(
  section: Section,
  roadmap: Roadmap,
  progress: Progress,
): SectionLockState {
  if (roadmap.archived) return { locked: true, reason: 'course_archived' };
  const rowById = new Map(progress.nodes.map(node => [node.nodeId, node]));
  const nodes = section.activities
    .filter(isEditableActivity)
    .filter(activity => !rowById.get(activity.id)?.hidden);
  if (nodes.length === 0) return { locked: false, reason: 'unknown' };
  if (pendingUnitPrerequisites(section, roadmap.sections, progress)) {
    return { locked: true, reason: 'unit_prerequisite_pending' };
  }
  // The backend resolves the gate of every node — prerequisites, mandatory content read and lives —
  // so when it reports this unit's nodes, trust its status: a unit with any node the student can
  // enter is open, and one whose nodes are all locked (a node without a row reads as locked) is
  // closed, with the backend's own `blockReason` as the reason. The derivation below is the
  // fallback for when there is no such progress data.
  const rows = nodes.map(activity => rowById.get(activity.id));
  if (rows.some(row => row !== undefined)) {
    if (rows.some(row => (row?.status ?? 'locked') !== 'locked')) {
      return { locked: false, reason: 'unknown' };
    }
    // Every node is locked, but some only for lives or reading: the student can still go in.
    if (rows.some(row => blocksOnlyTheAttempt(row?.blockReason))) {
      return { locked: false, reason: 'unknown' };
    }
    const reason = rows.find(row => row?.status === 'locked' && row.blockReason)?.blockReason;
    return { locked: true, reason: reason ?? 'prerequisite_pending' };
  }
  const completed = completedNodeIds(progress);
  const own = new Set(nodes.map(activity => activity.id));
  const reasons: NodeBlockReason[] = [];
  for (const activity of nodes) {
    // A prerequisite inside the same unit is not an entry barrier: it is satisfied as the student
    // advances through the unit. Only one from another unit keeps the whole unit closed.
    const fromOtherUnit = prerequisitesOf(nodeConnectionsOf(roadmap), activity.id).filter(
      id => !own.has(id),
    );
    if (fromOtherUnit.some(id => !completed.has(id))) {
      reasons.push('prerequisite_pending');
      continue;
    }
    const gate = nodeGateReason(roadmap, activity, progress, completed);
    if (gate === null || IN_UNIT_REASONS.has(gate)) return { locked: false, reason: 'unknown' };
    reasons.push(gate);
  }
  return { locked: true, reason: reasons[0] ?? 'prerequisite_pending' };
}

/**
 * The lock of a unit in words (HU-58, T-58.4): which units to complete before entering, all or any
 * of them, and how much XP is missing for its minimum. Only XP missing, only units, or both.
 */
export function unitLockMessage(lock: UnitLock): { key: string; params: Record<string, string> } {
  const names = lock.pendingNames;
  const xp = lock.missingXp > 0 ? { xp: String(lock.missingXp) } : null;
  if (names.length === 0) {
    return xp
      ? { key: 'worldsPage.unitLocked.xp', params: xp }
      : { key: 'worldsPage.unitLocked.generic', params: {} };
  }
  const suffix = xp ? 'Xp' : '';
  if (names.length === 1) {
    return { key: `worldsPage.unitLocked.one${suffix}`, params: { name: names[0], ...xp } };
  }
  return {
    key: `worldsPage.unitLocked.${lock.mode === 'OR' ? 'any' : 'all'}${suffix}`,
    params: { names: names.join(', '), ...xp },
  };
}

/**
 * What the student has to do next to open a unit, as a dictionary key and its params. When the unit
 * has rules of its own the step is the same list of units and XP the message names; otherwise the
 * reason the unit is closed says what to do (recover lives, wait for the date, ask the teacher...).
 */
export function unitLockNextStep(
  lock: UnitLock | null,
  reason: NodeBlockReason,
): { key: string; params: Record<string, string> } {
  if (lock) {
    const names = lock.pendingNames;
    const xp = lock.missingXp > 0 ? { xp: String(lock.missingXp) } : null;
    if (names.length === 0 && xp) {
      return { key: 'worldsPage.unitLocked.nextStep.xp', params: xp };
    }
    if (names.length > 0) {
      const suffix = xp ? 'Xp' : '';
      if (names.length === 1) {
        return {
          key: `worldsPage.unitLocked.nextStep.one${suffix}`,
          params: { name: names[0], ...xp },
        };
      }
      return {
        key: `worldsPage.unitLocked.nextStep.${lock.mode === 'OR' ? 'any' : 'all'}${suffix}`,
        params: { names: names.join(', '), ...xp },
      };
    }
  }
  const byReason: Partial<Record<NodeBlockReason, string>> = {
    course_archived: 'archived',
    node_unavailable: 'nodeUnavailable',
    no_lives: 'noLives',
    date_restricted: 'dateRestricted',
    exam_date_restricted: 'dateRestricted',
    group_restricted: 'groupRestricted',
    not_enrolled: 'notEnrolled',
  };
  const suffix = byReason[reason];
  return {
    key: suffix
      ? `worldsPage.unitLocked.nextStep.${suffix}`
      : 'worldsPage.unitLocked.nextStep.generic',
    params: {},
  };
}
