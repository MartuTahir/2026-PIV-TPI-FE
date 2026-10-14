import type {
  Activity,
  Connection,
  NodeBlockReason,
  PrerequisiteMode,
  Progress,
  Roadmap,
  Section,
} from '../data-access/roadmap/roadmap.models';

/**
 * Nodes above `nodeId` in its own unit. Only they can be its prerequisites: node rules live inside
 * a unit (the order between units is a rule of the units, not of their nodes), never point forward
 * and can never close a cycle. Empty for the first node of a unit and for an unknown node.
 */
export function nodesBefore(sections: Section[], nodeId: string): Activity[] {
  for (const section of sections) {
    const index = section.activities.findIndex(activity => activity.id === nodeId);
    if (index >= 0) return section.activities.slice(0, index);
  }
  return [];
}

/** Something a rule can require: a node or a unit, with what to show under its name. */
export interface RuleCandidate {
  readonly id: string;
  readonly name: string;
  readonly detail?: string;
  /** Requiring it would close a cycle. */
  readonly blocked: boolean;
}

/**
 * What the rule of a node can require: the nodes above it in its unit, plus any prerequisite saved
 * before (so it can be removed). A node that would close a cycle comes blocked unless saved.
 */
export function nodeRuleCandidates(
  sections: Section[],
  connections: Connection[],
  nodeId: string,
): RuleCandidate[] {
  const before = new Set(nodesBefore(sections, nodeId).map(node => node.id));
  const saved = new Set(prerequisitesOf(connections, nodeId));
  const blocked = nodesThatWouldCloseCycle(connections, nodeId);
  return sections.flatMap(section =>
    section.activities
      .filter(node => before.has(node.id) || saved.has(node.id))
      .map(node => ({
        id: node.id,
        name: node.name,
        detail: section.name,
        blocked: blocked.has(node.id) && !saved.has(node.id),
      })),
  );
}

/**
 * What the rule of a unit can require: the units before it in the course, plus any unit saved
 * before (so it can be removed). Requiring a later unit never makes sense, so it is not offered.
 */
export function unitRuleCandidates(sections: Section[], sectionId: string): RuleCandidate[] {
  const index = sections.findIndex(section => section.id === sectionId);
  if (index < 0) return [];
  const saved = new Set(sections[index].prerequisiteSectionIds ?? []);
  return sections
    .filter((section, i) => (i < index || saved.has(section.id)) && section.id !== sectionId)
    .map(section => ({ id: section.id, name: section.name, blocked: false }));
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
  const firstUnitIds = new Set(firstUnit.activities.map(a => a.id));
  if (!firstUnitIds.has(nodeId)) return [];
  if (firstUnit.activities[0]?.id === nodeId) return ['first-node'];
  return prerequisiteIds.some(id => !firstUnitIds.has(id))
    ? ['first-unit-depends-on-other-unit']
    : [];
}

/**
 * Why a locked node cannot be entered, for the in-memory adapter (HU-14). Mirrors the order of the
 * backend's gate: archived course, node switched off by the teacher, no lives (challenges only),
 * a prerequisite still pending, the section's mandatory content not read yet. A locked node that
 * none of those explains (the seed locks later units by order) falls back to a pending prerequisite.
 */
export function blockReasonOf(
  roadmap: Roadmap,
  section: Section,
  activity: Activity,
  progress: Progress,
): NodeBlockReason {
  const completed = new Set(
    progress.nodes.filter(node => node.status === 'completed').map(node => node.nodeId),
  );
  const isChallenge =
    activity.type === 'theoretical-challenge' || activity.type === 'practical-challenge';
  if (roadmap.archived) return 'course_archived';
  if (activity.available === false) return 'node_unavailable';
  if (isChallenge && progress.currentLives <= 0) return 'no_lives';
  if (prerequisitesOf(roadmap.connections, activity.id).some(id => !completed.has(id))) {
    return 'prerequisite_pending';
  }
  const evaluated = isChallenge || activity.type === 'boss';
  const unreadContent = section.activities.some(
    other => other.type === 'theory' && other.isMandatory && !completed.has(other.id),
  );
  return evaluated && unreadContent ? 'content_not_read' : 'prerequisite_pending';
}

/** Units the student still has to complete before entering a unit, and whether all or any. */
export interface UnitLock {
  readonly mode: PrerequisiteMode;
  readonly pendingNames: string[];
}

/**
 * Why the student cannot enter a unit yet, or null when they can. The backend decides it: the
 * unit is locked by its rules when its nodes come locked with `unit_prerequisite_pending`.
 * Without progress (a teacher, or not loaded yet) nothing is locked. The names are the required
 * units not complete yet (every mandatory node completed); all of them if none is found.
 */
export function unitLockOf(
  sections: Section[],
  progress: Progress | undefined,
  sectionId: string,
): UnitLock | null {
  const section = sections.find(candidate => candidate.id === sectionId);
  if (!section || !progress) return null;
  const byNode = new Map(progress.nodes.map(node => [node.nodeId, node]));
  const lockedByRules = section.activities.some(
    activity => byNode.get(activity.id)?.blockReason === 'unit_prerequisite_pending',
  );
  if (!lockedByRules) return null;
  const required = sections.filter(candidate =>
    (section.prerequisiteSectionIds ?? []).includes(candidate.id),
  );
  const isComplete = (unit: Section): boolean =>
    unit.activities
      .filter(activity => activity.isMandatory)
      .every(activity => byNode.get(activity.id)?.status === 'completed');
  const pending = required.filter(unit => !isComplete(unit));
  return {
    mode: section.prerequisiteMode ?? 'AND',
    pendingNames: (pending.length > 0 ? pending : required).map(unit => unit.name),
  };
}

/** The lock of a unit in words: which units to complete before entering, all or any of them. */
export function unitLockMessage(lock: UnitLock): { key: string; params: Record<string, string> } {
  const names = lock.pendingNames;
  if (names.length === 1) return { key: 'worldsPage.unitLocked.one', params: { name: names[0] } };
  return {
    key: lock.mode === 'OR' ? 'worldsPage.unitLocked.any' : 'worldsPage.unitLocked.all',
    params: { names: names.join(', ') },
  };
}
