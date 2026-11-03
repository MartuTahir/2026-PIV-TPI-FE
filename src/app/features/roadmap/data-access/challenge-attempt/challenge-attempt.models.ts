import { LivesPolicy } from '../roadmap/roadmap.models';

/**
 * Attempt kind the Motor creates for a node (mirror of the backend's `GateDtos.AttemptType`,
 * HU-48 T6): the node type decides first — an exam is `EXAM` — and otherwise the lives policy:
 * STANDARD -> NORMAL, RECOVERY -> LIVES, LLM -> LLM.
 */
export type AttemptKind = 'NORMAL' | 'LIVES' | 'LLM' | 'EXAM';

/**
 * Value of the intro's `itemEffects` query parameter for a node that does not restrict the item
 * effects, so a link without the parameter can be told apart and its rules read.
 */
export const ANY_ITEM_EFFECT = '*';

/**
 * Attempt kind of a node (same rule as the backend's `GateDtos.AttemptType.of`): an exam is `EXAM`
 * because it is taken without putting a life at stake; the rest follow their lives policy —
 * RECOVERY -> LIVES, LLM -> LLM, anything else (absent included) -> NORMAL.
 */
export function attemptKindOf(livesPolicy: LivesPolicy | undefined, isExam = false): AttemptKind {
  if (isExam) return 'EXAM';
  if (livesPolicy === 'RECOVERY') return 'LIVES';
  if (livesPolicy === 'LLM') return 'LLM';
  return 'NORMAL';
}

/**
 * Whether the next attempt puts a life at stake (same rule as the Motor's `lifeAtStake`: the
 * attempt number reaches `1 + retries`, i.e. one attempt is left). Only NORMAL attempts risk a
 * life; RECOVERY and LLM nodes never do.
 */
export function nextAttemptRisksLife(
  attemptsLeft: number | null | undefined,
  livesPolicy: LivesPolicy | undefined,
): boolean {
  return attemptKindOf(livesPolicy) === 'NORMAL' && attemptsLeft != null && attemptsLeft <= 1;
}

/**
 * Why the gate blocks opening an attempt (mirror of the backend's `GateReason`, v3 vocabulary).
 * A value the front does not know yet is read as `unknown` instead of breaking the screen.
 */
export type GateReason =
  | 'not_enrolled'
  | 'course_archived'
  | 'content_not_read'
  | 'prerequisite_pending'
  // A required unit (all its mandatory nodes) is still to be completed.
  | 'unit_prerequisite_pending'
  | 'no_lives'
  | 'lives_available'
  | 'group_restricted'
  | 'date_restricted'
  // Accounting or Courses did not answer and there is no fresh data (gate v1.4, HT-31 T-31.1).
  | 'origin_unavailable'
  // The Motor archived the node's challenge (gate v1.5, HT-32 T-32.1).
  | 'challenge_unavailable'
  | 'unknown';

/**
 * Decision of the gate, as the student pre-check answers it
 * (`GET /roadmap/courses/{courseId}/nodes/{nodeId}/eligibility`, `data` of the platform envelope).
 * `reason` is null only when `eligible` is true.
 */
export interface ChallengeEligibility {
  eligible: boolean;
  reason: GateReason | null;
  /** Challenge of the Motor linked to the node; null when the node has none. */
  challengeId: string | null;
  attemptType: AttemptKind;
  /**
   * Effective AI permission of the node (gate `ai_allowed`): the course cohort allows the AI and
   * the node does not forbid it. False means the attempt opens without the assistant; the Motor
   * is still the one that decides the workspace, so this only explains the screen.
   */
  aiAllowed: boolean;
}

/** Node types that open a Motor attempt through the roadmap. */
export type AttemptNodeType = 'practical-challenge' | 'theoretical-challenge';

/** Everything the gate and the Motor need to open one attempt, in the same tab. */
export interface OpenAttemptCommand {
  courseId: string;
  nodeId: string;
  /** Challenge configured on the node; the gate can override it with the Motor's own id. */
  challengeId: string;
  nodeType: AttemptNodeType;
  /** Unit the node belongs to, so the attempt can offer a way back to that unit (roadmap). */
  sectionId?: string;
  /**
   * Lives policy of the node. Required (even if undefined) so every entry point passes it: it is
   * what types the attempt when the gate cannot be consulted with the student's session.
   */
  livesPolicy: LivesPolicy | undefined;
  /** Whether the node is an exam: it is typed `EXAM` and never puts a life at stake. */
  isExam?: boolean;
  /**
   * Item effects the node allows (`allowedItemEffects` of the roadmap node). Absent when the node
   * does not restrict them; an empty list means none. The entry question marks the equipped items
   * it leaves out.
   */
  allowedItemEffects?: readonly string[];
  /**
   * Whether the screen does not know the node's effects (an intro opened from a link without
   * them): the entry question reads them from the roadmap. Without it, an absent
   * `allowedItemEffects` means the node does not restrict them.
   */
  nodeEffectsUnknown?: boolean;
  /**
   * Whether the challenge takes items, when the screen already read its intro; absent when it
   * did not, and the entry question reads it.
   */
  itemsAllowed?: boolean;
  /**
   * Runs once the attempt is really asked for: when the student confirms the entry question, or
   * right away when an open attempt is resumed. What a screen records for an attempt (the lives at
   * stake, the way back) goes here, so a declined question leaves nothing behind.
   */
  entering?: () => void;
  /** Runs once the Motor answers with the attempt, before the screen goes to it. */
  opened?: (attemptId: string) => void;
}
