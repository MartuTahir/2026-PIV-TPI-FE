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
 * Lifecycle of the GitHub repository behind a challenge (contract C2). The
 * backend only reports it when asynchronous provisioning is enabled; a missing
 * value always means `READY`, so every consumer treats absence as READY.
 */
export type ChallengeProvisioningStatus = 'PROVISIONING' | 'READY' | 'FAILED';

/**
 * Origin of the template files the editor was seeded with: the immutable base
 * template snapshot while the repository is being created, or the repository.
 */
export type TemplateSource = 'SNAPSHOT' | 'REPOSITORY';

/**
 * Provisioning fields the challenge endpoints add while the repository is created in the
 * background. Both can be absent (legacy challenges): that means READY.
 */
export interface ChallengeProvisioningFields {
  readonly provisioningStatus?: ChallengeProvisioningStatus | null;
  readonly provisioningErrorCode?: string | null;
}

/**
 * Detail of a practical challenge as returned by the challenge endpoints. It is
 * the same contract the attempt workspace reads, plus the optional provisioning
 * fields of the instant-workspace contract.
 */
export type PracticalChallengeResponse = PracticalChallengeDetail & ChallengeProvisioningFields;

/**
 * Body of `GET /challenges/{id}/provisioning-status` and of
 * `POST /challenges/{id}/provisioning/retry`. `baselineMatches` stays null until
 * READY and is only a hint: the editor compares the real repository content.
 */
export interface ChallengeProvisioningStatusResponse {
  readonly challengeId: string;
  readonly status: ChallengeProvisioningStatus;
  readonly retryable: boolean;
  readonly errorCode: string | null;
  readonly baselineMatches: boolean | null;
  readonly updatedAt: string;
}

/**
 * Provisioning state the editor learnt from a source other than the polling
 * endpoint (create response, challenge detail, template headers).
 */
export interface ChallengeProvisioningHint {
  readonly challengeId: string;
  readonly status: ChallengeProvisioningStatus;
  readonly errorCode: string | null;
}

/** Problem type slug the backend answers with while the repository is being created. */
export const CHALLENGE_PROVISIONING_PROBLEM = 'challenge-provisioning';
