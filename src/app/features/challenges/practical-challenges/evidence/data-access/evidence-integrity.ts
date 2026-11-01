import { PRACTICAL_CHALLENGE_API_PATH } from '../../data-access/practical-challenges.service';

/**
 * The teacher reads that help decide what to open and what to ask: the submissions that look like an
 * attempt, where its code came from, how it changed and what to ask in an oral defense, and the board of a
 * challenge in a course. None of them is a verdict: the backend never sends a fraud score and these models
 * have no field for one. The wire is snake_case; the shared case converter makes it camelCase here.
 */

/** Page size of the replay; the backend accepts up to 100. */
export const EVIDENCE_REPLAY_PAGE_SIZE = 20;

export const evidenceSimilarityEndpoint = (attemptId: string): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/assessment/attempts/${attemptId}/similarity`;

export const evidenceProvenanceEndpoint = (attemptId: string): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/assessment/attempts/${attemptId}/evidence/provenance`;

export const evidenceReplayEndpoint = (attemptId: string): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/assessment/attempts/${attemptId}/evidence/replay`;

export const evidenceDefensePointsEndpoint = (attemptId: string): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/assessment/attempts/${attemptId}/evidence/defense-points`;

export const courseIntegrityEndpoint = (courseId: string): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/courses/${courseId}/attempts/integrity`;

/** State of the comparison job, as the backend names it. */
export type SimilarityStatus =
  'NOT_REGISTERED' | 'PENDING' | 'CLAIMED' | 'DONE' | 'SKIPPED' | 'FAILED' | (string & {});

/** A stretch of code two submissions share, written so side A is the attempt being read. */
export interface MatchedFragment {
  readonly fileA: string;
  readonly startLineA: number;
  readonly endLineA: number;
  readonly fileB: string;
  readonly startLineB: number;
  readonly endLineB: number;
  /** Bounded text of each side; absent when it could not be read. */
  readonly snippetA?: string | null;
  readonly snippetB?: string | null;
}

export interface SimilarityPair {
  readonly otherAttemptId: string;
  readonly otherStudentId: string | null;
  /** From 0 to 1. */
  readonly score: number;
  readonly computedAt: string;
  readonly fragments: readonly MatchedFragment[];
}

export interface AttemptSimilarity {
  readonly attemptId: string;
  readonly status: SimilarityStatus;
  readonly algorithmVersion: string;
  readonly pairs: readonly SimilarityPair[];
}

/** Characters attributed by timing; always an estimate. */
export interface CodeProvenance {
  readonly attemptId: string;
  readonly estimated: boolean;
  readonly typedChars: number;
  readonly pastedChars: number;
  readonly aiSimilarChars: number;
  readonly unexplainedChars: number;
  readonly totalChars: number;
}

export type ProvenanceKey = 'typed' | 'pasted' | 'aiSimilar' | 'unexplained';

export interface ProvenanceShare {
  readonly key: ProvenanceKey;
  readonly chars: number;
  /** Whole percent of the total, 0 when there is nothing to share. */
  readonly percent: number;
}

const PERCENT = 100;

/** The four origins in display order, each with its share of the total. */
export function provenanceShares(provenance: CodeProvenance): readonly ProvenanceShare[] {
  const parts: readonly (readonly [ProvenanceKey, number])[] = [
    ['typed', provenance.typedChars],
    ['pasted', provenance.pastedChars],
    ['aiSimilar', provenance.aiSimilarChars],
    ['unexplained', provenance.unexplainedChars],
  ];
  const total = parts.reduce((sum, [, chars]) => sum + Math.max(0, chars), 0);
  return parts.map(([key, chars]) => ({
    key,
    chars: Math.max(0, chars),
    percent: total === 0 ? 0 : Math.round((Math.max(0, chars) * PERCENT) / total),
  }));
}

/** A similarity score from 0 to 1 as a whole percent, clamped. */
export function similarityPercent(score: number): number {
  return Math.min(PERCENT, Math.max(0, Math.round(score * PERCENT)));
}

export interface ReplayStep {
  readonly eventId: string;
  readonly at: string;
  readonly op: string | null;
  readonly linesAdded: number;
  readonly linesRemoved: number;
  /** The whole file after the change; null when it was erased or not recorded. */
  readonly content: string | null;
  /** The recorded text was cut at the agent limit, so the content is incomplete. */
  readonly partial: boolean;
  readonly erased: boolean;
}

export interface ReplayFile {
  readonly path: string;
  readonly steps: readonly ReplayStep[];
}

export interface CodeReplayPage {
  readonly attemptId: string;
  readonly totalSteps: number;
  readonly nextCursor: string | null;
  readonly files: readonly ReplayFile[];
}

/** One change of one file in the order the replay shows it. */
export interface ReplayEntry extends ReplayStep {
  readonly path: string;
}

/** Flattens the pages the replay has loaded into one list ordered by time. */
export function replayEntries(pages: readonly CodeReplayPage[]): readonly ReplayEntry[] {
  return pages
    .flatMap(page =>
      page.files.flatMap(file => file.steps.map(step => ({ ...step, path: file.path }))),
    )
    .sort((left, right) => Date.parse(left.at) - Date.parse(right.at));
}

export interface DefensePoint {
  /** The signal that picked it, a flag code. */
  readonly reasonCode: string;
  readonly file: string | null;
  /** The first lines of the text; null when it was never recorded. */
  readonly fragment: string | null;
  readonly chars: number;
  readonly eventIds: readonly string[];
}

export interface DefensePoints {
  readonly attemptId: string;
  readonly points: readonly DefensePoint[];
}

export type IntegrityOrigin = 'ENVIRONMENT' | 'LEGACY' | 'UNKNOWN' | (string & {});

export interface CourseIntegrityRow {
  readonly attemptId: string;
  readonly studentId: string | null;
  readonly submitted: boolean;
  readonly reviewSignalCount: number;
  readonly integritySignalCount: number;
  /** Review signals plus a chain break: what sets the order to open the attempts. */
  readonly priorityCount: number;
  readonly maxSimilarity: number | null;
  readonly similarityStatus: SimilarityStatus;
  readonly origin: IntegrityOrigin | null;
}

export interface CourseIntegrity {
  readonly courseId: string;
  readonly challengeId: string;
  readonly generatedAt: string;
  readonly nextCursor: string | null;
  readonly attempts: readonly CourseIntegrityRow[];
}

/** The board ordered by what to open first; ties keep a stable order by student. */
export function sortByPriority(rows: readonly CourseIntegrityRow[]): readonly CourseIntegrityRow[] {
  return [...rows].sort(
    (left, right) =>
      right.priorityCount - left.priorityCount ||
      (right.maxSimilarity ?? -1) - (left.maxSimilarity ?? -1) ||
      (left.studentId ?? left.attemptId).localeCompare(right.studentId ?? right.attemptId),
  );
}
