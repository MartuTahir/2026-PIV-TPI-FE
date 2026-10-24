import type {
  Connection,
  PrerequisiteMode,
  NodeProgress,
} from '../data-access/roadmap/roadmap.models';
import { blocksOnlyTheAttempt, prerequisitesOf } from './unlock-rules';

/**
 * What the student's progress tells the 3D world about the fog. The world used to reveal a stretch
 * only when the tower before it in the array was complete, which ignored every unlock rule the
 * teacher configured (HU-13). This helper derives the open stretches from the real prerequisite
 * graph (`Roadmap.connections`) and the student's completed nodes instead.
 */
export interface WorldUnlockInput {
  /** Tower/stretch ids in the order the world draws them (the four clocks of the island). */
  readonly towerIds: readonly string[];
  /** Prerequisite edges between nodes (`Roadmap.connections`). */
  readonly connections: readonly Connection[];
  /** Nodes the student already completed (backend progress merged with the local visits). */
  readonly completed: ReadonlySet<string>;
  /**
   * Stretch (tower) a node belongs to: its own id for a tower, the tower's id for the chests the
   * world grouped with it. Undefined for a node with no place in this island.
   */
  readonly stretchOf: (nodeId: string) => string | undefined;
  /** Whether a stretch is fully complete (its challenge passed and its content read). */
  readonly isStretchComplete: (towerId: string) => boolean;
  /** Unlock mode the teacher set for a node; absent means 'AND' (`prerequisiteModeOf`). */
  readonly modeOf: (nodeId: string) => PrerequisiteMode;
}

/** The stretches the fog reveals and where it stops. */
export interface WorldUnlock {
  /** Tower ids whose prerequisites are met (their whole stretch, chests included, is revealed). */
  readonly open: ReadonlySet<string>;
  /** First tower in draw order still under the fog; the wall anchors at its stretch. Null = none. */
  readonly frontier: string | null;
}

/**
 * Open stretches of a 3D world from the prerequisite graph and the student's progress.
 *
 * A tower opens when its prerequisites (the origins of the edges pointing to it) are completed,
 * combining them with the mode the teacher chose (AND: all, OR: any). A rule whose origin lives in
 * the tower's own stretch (a chest feeding its challenge) is not a fog prerequisite: those chests
 * are revealed with the stretch and must stay reachable to unblock it. Without any rule at all
 * (an in-memory/mock world the teacher never configured) the old linear reveal is kept, one stretch
 * at a time, so the offline island still plays.
 */
export function worldUnlockOf(input: WorldUnlockInput): WorldUnlock {
  const { towerIds, connections, completed, stretchOf, isStretchComplete, modeOf } = input;
  const open = new Set<string>();
  towerIds.forEach((towerId, index) => {
    const prerequisites = prerequisitesOf(connections, towerId).filter(
      id => stretchOf(id) !== towerId,
    );
    const unlocked =
      prerequisites.length === 0
        ? index === 0 || isStretchComplete(towerIds[index - 1])
        : modeOf(towerId) === 'OR'
          ? prerequisites.some(id => completed.has(id))
          : prerequisites.every(id => completed.has(id));
    if (unlocked) open.add(towerId);
  });
  return { open, frontier: towerIds.find(id => !open.has(id)) ?? null };
}

/**
 * Whether the node's own prerequisites are met (no fallback): all of them with 'AND' (the
 * backend's default), any one with 'OR'. A node without rules is open. Used for each node the
 * world fogs on its own (a chest with its own prerequisite), where the linear reveal of a tower
 * would hide the wrong node.
 */
export function prerequisiteRuleMetOf(
  nodeId: string,
  input: Pick<WorldUnlockInput, 'connections' | 'completed' | 'modeOf'>,
): boolean {
  const prerequisites = prerequisitesOf(input.connections, nodeId);
  if (prerequisites.length === 0) return true;
  return input.modeOf(nodeId) === 'OR'
    ? prerequisites.some(id => input.completed.has(id))
    : prerequisites.every(id => input.completed.has(id));
}

/**
 * The fog once the backend reported the unit's nodes. It follows each tower's status, with two
 * exceptions that would otherwise trap the student in front of the wall: a tower locked only for
 * lives or reading is still reachable (only the attempt is blocked), and one waiting for a node of
 * its own stretch (a chest feeding its challenge) opens when the graph derivation `derived` says so,
 * since that chest has to be reachable to unblock it. A tower with no progress row reads as locked.
 */
export function worldUnlockWithProgress(
  towerIds: readonly string[],
  rows: ReadonlyMap<string, NodeProgress>,
  derived: WorldUnlock,
): WorldUnlock {
  const open = new Set(
    towerIds.filter(id => {
      const row = rows.get(id);
      if ((row?.status ?? 'locked') !== 'locked') return true;
      if (blocksOnlyTheAttempt(row?.blockReason)) return true;
      return row?.blockReason === 'prerequisite_pending' && derived.open.has(id);
    }),
  );
  return { open, frontier: towerIds.find(id => !open.has(id)) ?? null };
}
