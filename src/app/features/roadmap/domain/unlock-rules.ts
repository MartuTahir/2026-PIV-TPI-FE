import type { Connection, Section } from '../data-access/roadmap/roadmap.models';

/** Current prerequisites of a node: the origins of the edges that point to it. */
export function prerequisitesOf(connections: Connection[], nodeId: string): string[] {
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
