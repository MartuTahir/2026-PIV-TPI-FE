import type { Difficulty, ItemEffect, NodeType } from '../roadmap/roadmap.models';

/**
 * Modality of the Motor catalog a challenge belongs to (HU-47). It is the value the
 * `challenge-pool` endpoint filters by, and the one a roadmap node type maps to.
 */
export type ChallengePoolType = 'PRACTICAL' | 'THEORETICAL';

/**
 * A challenge of the Motor catalog the teacher can link to a roadmap challenge node (HU-47).
 * Mirrors `{ challenge_id, type, title, difficulty, author_id }` from the backend.
 */
export interface ChallengePoolItem {
  challengeId: string;
  type: ChallengePoolType;
  title: string;
  difficulty: Difficulty;
  authorId: string;
}

/**
 * What the editor can offer for a challenge node (HU-47): `loading` while the Motor catalog is
 * being read, `error` when it did not answer, `empty` when the catalog has no challenge of that
 * type, and `ready` with the challenges to choose from.
 */
export interface ChallengePoolChoices {
  status: 'loading' | 'error' | 'empty' | 'ready';
  challenges: ChallengePoolItem[];
}

/**
 * Both modalities the editor may need at once, keyed by the Motor challenge type. The node type
 * can change inside the dialog, so the whole catalog travels down to the presentational component.
 */
export interface ChallengePoolCatalog {
  PRACTICAL: ChallengePoolChoices;
  THEORETICAL: ChallengePoolChoices;
}

/** Safe default: nothing loaded yet, so the selector shows its loading state. */
export function emptyChallengePoolCatalog(): ChallengePoolCatalog {
  const loading: ChallengePoolChoices = { status: 'loading', challenges: [] };
  return { PRACTICAL: loading, THEORETICAL: loading };
}

/** Motor challenge type a roadmap node type reads; only challenge nodes have one (HU-47). */
export function challengePoolTypeOf(type: NodeType): ChallengePoolType | undefined {
  if (type === 'practical-challenge') return 'PRACTICAL';
  if (type === 'theoretical-challenge') return 'THEORETICAL';
  return undefined;
}

/**
 * Configuration the Motor already has for the challenge a node links to, so the node editor can
 * show it instead of an empty field (E-03). Every value is a starting point the teacher may override
 * for this node and course; `null` means the challenge does not say or does not restrict it.
 *
 * The pool itself only carries id, type, title and difficulty, so these values are read from the
 * challenge once one is chosen (see `challengeDefaultsOf`).
 */
export interface MotorChallengeDefaults {
  /** Attempts the challenge allows (`retries`), or null when unknown. */
  readonly retries: number | null;
  /** Minutes the challenge allows, or null when it has no time limit or it is unknown. */
  readonly timeLimitMinutes: number | null;
  /** Item effects the challenge allows, or null when it does not restrict them. */
  readonly allowedItemEffects: readonly ItemEffect[] | null;
  /** Whether the challenge allows the platform AI, or null when unknown. */
  readonly usesAi: boolean | null;
}
