import { Injectable } from '@angular/core';

import { withSubsections, type Section } from '../roadmap/roadmap.models';

/** Node types that carry a Motor challenge. */
export type RecoveryChallengeType = 'practical-challenge' | 'theoretical-challenge';

/** What the picker needs to choose the challenge a recovery attempt opens. */
export interface RecoveryPoolRequest {
  readonly studentId: string;
  readonly courseId: string;
  /** Recovery node that is opening the attempt: the rotation is kept per node. */
  readonly nodeId: string;
  /** Modality of the node, so the pool offers challenges of the same kind. */
  readonly nodeType: RecoveryChallengeType;
  /** Units of the open roadmap: their challenges are the pool (same ones the map shows). */
  readonly sections: readonly Section[];
  /** Nodes the student already completed, to skip the challenges they already passed. */
  readonly completedNodeIds: ReadonlySet<string>;
}

/**
 * Picks the challenge a recovery node opens.
 *
 * The recovery node gives a life back every time the student runs out of lives, so it cannot keep
 * opening the same challenge: a passed one is refused by the Motor. Until the roadmap resolves this
 * per student, the picker rotates over the challenges the roadmap already links, which needs no
 * request and no extra permission (the Motor catalog is staff-only).
 *
 * The rotation is per attempt and per node: the same student gets a different challenge on every
 * attempt, starting at a different point than their classmates.
 */
@Injectable({ providedIn: 'root' })
export class RecoveryChallengePicker {
  /** Attempt opened so far, per student + course + node. It is a session counter, not a record. */
  private readonly rotations = new Map<string, number>();

  /**
   * Challenge to open, or `null` when the roadmap links none of that modality.
   * @param request the open roadmap and who is playing
   */
  pick(request: RecoveryPoolRequest): string | null {
    const pool = recoveryPoolOf(request.sections, request.nodeType);
    if (pool.length === 0) return null;
    const passed = passedChallengesOf(request.sections, request.completedNodeIds);
    // Passed challenges are left out while there is anything else to try; when the student went
    // through the whole pool, any of them is better than a recovery node that opens nothing.
    const fresh = pool.filter(challengeId => !passed.has(challengeId));
    const candidates = fresh.length > 0 ? fresh : pool;
    const key = `${request.studentId}|${request.courseId}|${request.nodeId}`;
    const attempt = this.rotations.get(key) ?? 0;
    this.rotations.set(key, attempt + 1);
    if (fresh.length === 0) {
      // Nothing left to skip: at random, so it does not always land on the same one.
      return candidates[Math.floor(Math.random() * candidates.length)] ?? null;
    }
    const start = offsetOf(key);
    return candidates[(start + attempt) % candidates.length] ?? null;
  }

  /** Forgets the rotation of a student, so a fresh session starts over. */
  reset(): void {
    this.rotations.clear();
  }
}

/** Every challenge the roadmap links, in map order and without repeats, of one modality. */
export function recoveryPoolOf(
  sections: readonly Section[],
  nodeType: RecoveryChallengeType,
): string[] {
  const pool: string[] = [];
  for (const section of withSubsections([...sections])) {
    for (const activity of section.activities) {
      if (activity.type !== nodeType || !activity.challengeId) continue;
      if (!pool.includes(activity.challengeId)) pool.push(activity.challengeId);
    }
  }
  return pool;
}

/** Challenges of the nodes the student already completed. */
export function passedChallengesOf(
  sections: readonly Section[],
  completedNodeIds: ReadonlySet<string>,
): Set<string> {
  const passed = new Set<string>();
  for (const section of withSubsections([...sections])) {
    for (const activity of section.activities) {
      if (activity.challengeId && completedNodeIds.has(activity.id))
        passed.add(activity.challengeId);
    }
  }
  return passed;
}

/** Stable start of the rotation, so two students do not begin with the same challenge. */
function offsetOf(key: string): number {
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) % 100_003;
  }
  return hash;
}
