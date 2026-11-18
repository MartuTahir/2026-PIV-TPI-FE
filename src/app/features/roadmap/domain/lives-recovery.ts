import {
  withSubsections,
  type Activity,
  type Section,
} from '../data-access/roadmap/roadmap.models';

/** A recovery node and the unit that holds it. */
export interface RecoveryNode {
  readonly nodeId: string;
  readonly sectionId: string;
}

/**
 * Whether a node is a challenge that can spend a life. Only a theoretical or practical challenge
 * with the standard lives policy does; an exam, a recovery and the «no consume» profile do not.
 * A node without a challenge cannot be taken, so it spends nothing.
 * @param activity node to classify
 * @returns true when a failed attempt on it can cost a life
 */
export function spendsLives(
  activity: Pick<Activity, 'type' | 'livesPolicy' | 'challengeId'>,
): boolean {
  return (
    (activity.type === 'theoretical-challenge' || activity.type === 'practical-challenge') &&
    (activity.livesPolicy ?? 'STANDARD') === 'STANDARD' &&
    !!activity.challengeId
  );
}

/**
 * The first recovery node of the roadmap, preferring the unit the student is in.
 *
 * A course must offer one, so the world uses it to lead the student out of «no lives»: a recovery
 * challenge is the only one that opens with zero lives and gives one back.
 * @param sections units of the open roadmap
 * @param currentSectionId unit the student is in, if any
 * @returns the node and its unit, or `null` when the roadmap has no recovery node
 */
export function recoveryNodeOf(
  sections: readonly Section[],
  currentSectionId?: string | null,
): RecoveryNode | null {
  const units = withSubsections([...sections]);
  // A recovery node only counts when it can be taken: a policy without a challenge has
  // nothing to open. Same rule as `RoadmapStore.isLastRecoveryNode`, so the banner, the
  // guard and the way out never disagree.
  const candidates = units.flatMap(section =>
    section.activities
      .filter(activity => activity.livesPolicy === 'RECOVERY' && !!activity.challengeId)
      .map(activity => ({ nodeId: activity.id, sectionId: section.id })),
  );
  if (candidates.length === 0) return null;
  // The unit the student is already in is the shortest walk; the roadmap order decides otherwise.
  return candidates.find(candidate => candidate.sectionId === currentSectionId) ?? candidates[0];
}

/**
 * Whether the roadmap still has a recovery node to offer.
 * @param sections units of the open roadmap
 * @returns true when at least one recovery challenge exists
 */
export function hasRecoveryNode(sections: readonly Section[]): boolean {
  return recoveryNodeOf(sections) !== null;
}
