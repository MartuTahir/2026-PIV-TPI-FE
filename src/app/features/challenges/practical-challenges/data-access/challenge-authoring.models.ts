/**
 * Domain models for the professor authoring flow (G05): creating a practical
 * challenge and editing its statement and template content.
 *
 * Like the attempt-workspace models, these mirror the raw camelCase DTOs of the
 * `tpi-practical-challenge` microservice and are intentionally NOT wrapped in
 * the standard `ApiResponse`/`PaginatedResponse` envelopes.
 */

import {
  ChallengeType,
  Difficulty,
  PracticalChallengeDetail,
  ProgrammingLanguage,
  WorkspaceFileDto,
} from './practical-challenges.models';

/**
 * Body of `POST /challenges`: creates a practical challenge. The `challengeId`
 * is generated upstream (Tema 03) and sent as the challenge identifier.
 */
export interface PracticalChallengeCreateRequest {
  readonly challengeId: string;
  readonly title: string;
  readonly statement: string;
  readonly difficulty: Difficulty;
  readonly type: ChallengeType;
  readonly language: ProgrammingLanguage;
  readonly courseId: string;
}

/**
 * Body of `PATCH /challenges/{id}`: edits the statement of a challenge. The
 * statement is the source of truth of the `consigna.md` file, which the backend
 * re-derives on the template.
 */
export interface PracticalChallengeUpdateRequest {
  readonly statement: string;
}

/**
 * Body of `POST /challenges/{id}/template/sync`: commits the professor content
 * and removes the given paths. A deletion is a normal commit, so the removed
 * content stays in the branch history.
 */
export interface TemplateSyncRequest {
  readonly files: readonly WorkspaceFileDto[];
  readonly deletedPaths?: readonly string[];
}

/**
 * Readiness of the authoring content of a challenge, matching
 * `ChallengeContentStatusResponse`. `missing` names every piece that is still
 * required, so the editor can tell the professor what is left.
 */
export interface ChallengeContentStatus {
  readonly complete: boolean;
  readonly missing: readonly string[];
}

/**
 * Detail of a practical challenge as returned by the challenge endpoints. It is
 * the same contract the attempt workspace reads, so it is reused as-is.
 */
export type PracticalChallengeResponse = PracticalChallengeDetail;

/**
 * Summary of a practical challenge, matching `PracticalChallengeSummaryResponse`
 * as returned by the challenge listing. `testCount` is null until the content
 * repository exists.
 */
export interface PracticalChallengeSummary {
  readonly id: string;
  readonly title: string;
  readonly difficulty: Difficulty | null;
  readonly creationDatetime: string;
  readonly testCount: number | null;
}
