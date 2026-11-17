/** Who may start a theoretical challenge: every student, or only the groups and students picked. */
export type ChallengeAudienceMode = 'ALL' | 'RESTRICTED';

/** A cohort group named by the audience of a challenge. */
export interface ChallengeAudienceGroup {
  id: string;
  name: string;
}

/** A student named by the audience of a challenge. */
export interface ChallengeAudienceStudent {
  id: string;
}

/** The audience of a challenge as the backend stores it. */
export interface ChallengeAudience {
  mode: ChallengeAudienceMode;
  groups: ChallengeAudienceGroup[];
  students: ChallengeAudienceStudent[];
  /** Name of the professor who last changed it, when the backend knows it. */
  updatedBy: string | null;
  /** ISO instant of the last change, or null when it was never changed. */
  updatedAt: string | null;
}

/**
 * The audience the professor picks: empty lists mean every student. This is the value the picker
 * emits and the value sent to the backend.
 */
export interface ChallengeAudienceSelection {
  groups: string[];
  students: string[];
}

/**
 * Body of `PUT .../audience`. `ALL` goes with empty lists; `RESTRICTED` needs at least one group or
 * student, or the backend refuses it.
 */
export interface SaveChallengeAudienceRequest {
  mode: ChallengeAudienceMode;
  groups: string[];
  students: string[];
}

/** Why a student may or may not start a challenge; null when they may. */
export type ChallengeEligibilityReason = 'NOT_IN_AUDIENCE';

/** Answer of `GET .../eligibility` for the student asking. */
export interface ChallengeEligibility {
  eligible: boolean;
  reason: ChallengeEligibilityReason | null;
}

/** Body of the batch eligibility read: the challenges of one screen. */
export interface ChallengeEligibilityBatchRequest {
  challengeIds: string[];
}

/** One answer of the batch eligibility read, for the challenge it names. */
export interface ChallengeEligibilityItem {
  challengeId: string;
  eligible: boolean;
  reason: ChallengeEligibilityReason | null;
}

/** Answer of `POST .../eligibility`: one item per challenge asked. */
export interface ChallengeEligibilityBatch {
  items: ChallengeEligibilityItem[];
}

/**
 * Empty audience: every student of the cohort may start the challenge. Frozen, so a consumer that
 * tries to push into it fails loudly instead of polluting every other use.
 */
export const EVERYONE_AUDIENCE: ChallengeAudienceSelection = Object.freeze({
  groups: Object.freeze([] as string[]) as string[],
  students: Object.freeze([] as string[]) as string[],
});

/**
 * Maps the backend audience to the selection the picker edits. The mode is not stored in the
 * selection: an audience without groups or students is "all".
 * @param audience the audience the backend answered
 * @returns the groups and students chosen, empty when every student may start
 */
export const audienceToSelection = (audience: ChallengeAudience): ChallengeAudienceSelection =>
  audience.mode === 'RESTRICTED'
    ? {
        groups: audience.groups.map(group => group.id),
        students: audience.students.map(student => student.id),
      }
    : EVERYONE_AUDIENCE;

/**
 * Whether a selection restricts the challenge. A selection with nothing picked is "all".
 * @param selection the picker's value
 * @returns true when at least one group or student is picked
 */
export const isRestricted = (selection: ChallengeAudienceSelection): boolean =>
  selection.groups.length > 0 || selection.students.length > 0;
