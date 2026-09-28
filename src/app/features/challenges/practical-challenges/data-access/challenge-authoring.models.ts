/**
 * Domain models for the professor authoring flow (G05): editing the statement
 * and the template content of a practical challenge imported from Motor.
 *
 * Like the attempt-workspace models, these mirror the raw camelCase DTOs of the
 * `tpi-practical-challenge` microservice and are intentionally NOT wrapped in
 * the standard `ApiResponse`/`PaginatedResponse` envelopes.
 */

import { PracticalChallengeDetail, WorkspaceFileDto } from './practical-challenges.models';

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
