import { isEditableActivity, type Section } from '../roadmap/roadmap.models';

/** Modality of the challenge a recovery node will open. */
export type RecoveryChallengeType = 'THEORETICAL' | 'PRACTICAL';

/** One section of a recovery generation batch. */
export interface RecoverySectionPlan {
  readonly sectionId: string;
  readonly type: RecoveryChallengeType;
}

/**
 * Picks the modality of the recovery challenge of a section. A section with both theoretical and
 * practical challenges lets the batch choose at random; a section with one modality keeps it; a
 * section without challenges starts theoretical, the modality the question generator can always
 * create.
 * @param section section the recovery node goes into
 * @param random source of randomness, injectable for the specs
 * @returns the modality to generate
 */
export function recoveryTypeFor(
  section: Section,
  random: () => number = Math.random,
): RecoveryChallengeType {
  const nodes = section.activities.filter(isEditableActivity);
  const theoretical = nodes.some(node => node.type === 'theoretical-challenge');
  const practical = nodes.some(node => node.type === 'practical-challenge');
  if (theoretical && practical) return random() < 0.5 ? 'THEORETICAL' : 'PRACTICAL';
  if (practical) return 'PRACTICAL';
  return 'THEORETICAL';
}

/**
 * One entry per section that still needs a recovery node, with the modality already chosen.
 * @param sections sections that need a recovery node, in roadmap order
 * @param random source of randomness, injectable for the specs
 * @returns the batch plan
 */
export function recoveryPlanFor(
  sections: readonly Section[],
  random: () => number = Math.random,
): RecoverySectionPlan[] {
  return sections.map(section => ({
    sectionId: section.id,
    type: recoveryTypeFor(section, random),
  }));
}

/** Serializes a plan for the URL: `sectionId:TYPE,sectionId:TYPE`. */
export function encodeRecoveryPlan(plan: readonly RecoverySectionPlan[]): string {
  return plan.map(entry => `${entry.sectionId}:${entry.type}`).join(',');
}

/**
 * Reads a plan from the URL. Unknown or malformed entries are dropped, so a hand-edited query
 * never sends the page to a section that does not exist.
 * @param raw query value, already split from the URL
 * @returns the valid entries, in their original order
 */
export function decodeRecoveryPlan(raw: string | null | undefined): RecoverySectionPlan[] {
  if (!raw) return [];
  const plan: RecoverySectionPlan[] = [];
  for (const entry of raw.split(',')) {
    const [sectionId, type] = entry.split(':');
    if (!sectionId) continue;
    if (type !== 'THEORETICAL' && type !== 'PRACTICAL') continue;
    plan.push({ sectionId, type });
  }
  return plan;
}
