/**
 * Domain models for the Virtual Peer Code Review (VPCR) practical challenge.
 * These types mirror the DTOs returned by the tpi-practical-challenge microservice VPCR endpoints.
 */

/** VPCR content lifecycle status. */
export type VpcrContentStatus = 'DRAFT' | 'READY';

/** Whether VPCR authoring content for a challenge is READY and which version carries it. */
export interface VpcrContentStatusResponse {
  readonly content_ready: boolean;
  readonly version_number: number | null;
}

/** Review decision submitted by a student. */
export type VpcrDecision = 'APPROVE' | 'REQUEST_CHANGES' | 'COMMENT_ONLY';

/** Comment severity levels. */
export type VpcrSeverity = 'BLOCKER' | 'MAJOR' | 'MINOR' | 'SUGGESTION';

/** Diff side: original or modified. */
export type VpcrSide = 'OLD' | 'NEW';

/** Comment target kind. */
export type VpcrTargetType = 'FILE' | 'PR_MESSAGE';

/** Pull-request part targeted by a comment. */
export type VpcrPrPart = 'TITLE' | 'DESCRIPTION' | 'BRANCH' | 'GENERAL';

/** Branch role associated with a comment. */
export type VpcrBranchRole = 'SOURCE' | 'TARGET';

/** File status in the diff. */
export type VpcrFileStatus = 'ADDED' | 'REMOVED' | 'MODIFIED' | 'UNCHANGED';

/** Diff line kind. */
export type VpcrDiffLineKind = 'ADD' | 'DEL' | 'CTX';

// ============================================================================
// Request/Input Models
// ============================================================================

/** Pull-request metadata for VPCR authoring. */
export interface VpcrPullRequest {
  readonly number: number | null;
  readonly title: string | null;
  readonly description: string | null;
  readonly author: string | null;
  readonly state: string | null;
  readonly headBranch: string | null;
  readonly baseBranch: string | null;
}

/** File input containing original and/or modified content. */
export interface VpcrFileInput {
  readonly path: string;
  readonly originalContent: string | null;
  readonly modifiedContent: string | null;
}

/** Anchor for an expected finding in the diff. */
export interface VpcrExpectedFindingAnchorInput {
  readonly side: VpcrSide | null;
  readonly startLine: number | null;
  readonly endLine: number | null;
  readonly diffHash: string | null;
  readonly fingerprint: string | null;
}

/** Expected finding that the teacher wants students to find. */
export interface VpcrExpectedFindingInput {
  readonly title: string | null;
  readonly severity: VpcrSeverity | null;
  readonly filePath: string | null;
  readonly anchors: readonly VpcrExpectedFindingAnchorInput[] | null;
  readonly explanation: string | null;
}

/** Complete request to create/update VPCR challenge content. */
export interface VpcrReviewChallengeRequest {
  readonly title: string | null;
  readonly statement: string | null;
  readonly pullRequest: VpcrPullRequest | null;
  readonly conventions: readonly string[] | null;
  readonly language: string | null;
  readonly contentLanguage: string | null;
  readonly evaluationConfigRef: string | null;
  readonly lockVersion: number | null;
  readonly files: readonly VpcrFileInput[] | null;
  readonly expectedFindings: readonly VpcrExpectedFindingInput[] | null;
}

/** Comment input submitted by a student. */
export interface VpcrReviewCommentInput {
  readonly filePath: string | null;
  readonly targetType: VpcrTargetType | null;
  readonly startLine: number | null;
  readonly endLine: number | null;
  readonly side: VpcrSide | null;
  readonly prPart: VpcrPrPart | null;
  readonly branchRole: VpcrBranchRole | null;
  readonly severity: VpcrSeverity | null;
  readonly body: string | null;
  readonly suggestedFix: string | null;
}

/** Complete submission request for a VPCR attempt. */
export interface VpcrReviewSubmissionRequest {
  readonly summary: string | null;
  readonly decision: VpcrDecision | null;
  readonly comments: readonly VpcrReviewCommentInput[] | null;
}

// ============================================================================
// Response/Output Models
// ============================================================================

/** Validation problem for VPCR content. */
export interface VpcrChallengeValidationProblem {
  readonly field: string | null;
  readonly message: string | null;
  readonly code: string | null;
}

/** Anchor input for the anchor preview endpoint. */
export interface VpcrAnchorInput {
  readonly file_path: string | null;
  readonly side: string | null;
  readonly start_line: number | null;
  readonly end_line: number | null;
}

/** Anchor preview request (authoring content + anchor range). */
export interface VpcrAnchorPreviewRequest {
  readonly content: VpcrReviewChallengeRequest;
  readonly anchor: VpcrAnchorInput;
}

/** Anchor preview response (diff_hash + fingerprint). */
export interface VpcrAnchorPreviewResponse {
  readonly diff_hash: string;
  readonly fingerprint: string | null;
  readonly valid: boolean;
  readonly problems: readonly VpcrChallengeValidationProblem[];
}

/** Expected finding anchor in authoring response. */
export interface VpcrExpectedFindingAnchor {
  readonly side: string | null;
  readonly startLine: number | null;
  readonly endLine: number | null;
  readonly diffHash: string | null;
  readonly fingerprint: string | null;
  readonly stale: boolean | null;
}

/** Expected finding in authoring response. */
export interface VpcrExpectedFindingResponse {
  readonly title: string | null;
  readonly severity: string | null;
  readonly filePath: string | null;
  readonly anchors: readonly VpcrExpectedFindingAnchor[] | null;
  readonly explanation: string | null;
}

/** Complete authoring response for VPCR challenge. */
export interface VpcrReviewChallengeAuthoringResponse {
  readonly title: string | null;
  readonly statement: string | null;
  readonly language: string | null;
  readonly contentLanguage: string | null;
  readonly pullRequest: VpcrPullRequest | null;
  readonly conventions: readonly string[] | null;
  readonly files: readonly VpcrFileInput[] | null;
  readonly evaluationConfigRef: string | null;
  readonly contentVersionId: string | null;
  readonly versionNumber: number | null;
  readonly lockVersion: number | null;
  readonly status: VpcrContentStatus | null;
  readonly contentHash: string | null;
  readonly diff_hash: string | null;
  readonly problems: readonly VpcrChallengeValidationProblem[] | null;
  readonly warnings: readonly VpcrChallengeValidationProblem[] | null;
  readonly expectedFindings: readonly VpcrExpectedFindingResponse[] | null;
}

/** Diff line in preview/response. */
export interface VpcrDiffLine {
  readonly kind: VpcrDiffLineKind | null;
  readonly oldLine: number | null;
  readonly newLine: number | null;
  readonly content: string | null;
  readonly noNewlineAtEndOfFile: boolean | null;
}

/** Hunk in diff structure. */
export interface VpcrDiffHunk {
  readonly oldStart: number | null;
  readonly oldCount: number | null;
  readonly newStart: number | null;
  readonly newCount: number | null;
  readonly lines: readonly VpcrDiffLine[] | null;
}

/** File diff in preview/response. */
export interface VpcrDiffFile {
  readonly path: string | null;
  readonly status: VpcrFileStatus | null;
  readonly additions: number | null;
  readonly deletions: number | null;
  readonly hunks: readonly VpcrDiffHunk[] | null;
}

/** Preview response for VPCR authoring. */
export interface VpcrReviewChallengePreviewResponse {
  readonly files: readonly VpcrDiffFile[] | null;
  readonly warnings: readonly string[] | null;
  readonly diff_hash: string | null;
}

/** Limits for student submission. */
export interface VpcrSubmissionLimits {
  readonly maxComments: number | null;
  readonly maxBodyChars: number | null;
  readonly maxSuggestedFixChars: number | null;
  readonly maxSummaryChars: number | null;
}

/** Complete diff response for student. */
export interface VpcrDiffResponse {
  readonly files: readonly VpcrDiffFile[] | null;
}

/** Student-safe projection of VPCR content for an attempt. */
export interface VpcrReviewContentStudentResponse {
  readonly contentVersionId: string | null;
  readonly title: string | null;
  readonly statement: string | null;
  readonly language: string | null;
  readonly contentLanguage: string | null;
  readonly pullRequest: VpcrPullRequest | null;
  readonly conventions: readonly string[] | null;
  readonly severityScale: readonly string[] | null;
  readonly limits: VpcrSubmissionLimits | null;
  readonly diff: VpcrDiffResponse | null;
}

/** Student comment in submission response. */
export interface VpcrReviewCommentResponse {
  readonly id: string | null;
  readonly position: number | null;
  readonly filePath: string | null;
  readonly targetType: VpcrTargetType | null;
  readonly startLine: number | null;
  readonly endLine: number | null;
  readonly side: VpcrSide | null;
  readonly prPart: VpcrPrPart | null;
  readonly branchRole: VpcrBranchRole | null;
  readonly severity: VpcrSeverity | null;
  readonly body: string | null;
  readonly suggestedFix: string | null;
}

/** Complete submission response. */
export interface VpcrReviewSubmissionResponse {
  readonly id: string | null;
  readonly submissionId: string | null;
  readonly attemptId: string | null;
  readonly summary: string | null;
  readonly decision: VpcrDecision | null;
  readonly submittedAt: string | null;
  readonly status: string | null;
  readonly comments: readonly VpcrReviewCommentResponse[] | null;
  readonly challenge_type: string | null;
}

// ============================================================================
// Convenience Types for Internal Use
// ============================================================================

/** Simplified file diff for UI rendering. */
export interface VpcrFileDiffUi {
  readonly path: string;
  readonly status: VpcrFileStatus;
  readonly additions: number;
  readonly deletions: number;
  readonly hunks: readonly VpcrHunkUi[];
}

/** Simplified hunk for UI rendering. */
export interface VpcrHunkUi {
  readonly oldStart: number;
  readonly oldCount: number;
  readonly newStart: number;
  readonly newCount: number;
  readonly lines: readonly VpcrLineUi[];
}

/** Simplified line for UI rendering with metadata. */
export interface VpcrLineUi {
  readonly kind: VpcrDiffLineKind;
  readonly oldLine: number | null;
  readonly newLine: number | null;
  readonly content: string;
  readonly noNewlineAtEndOfFile: boolean;
}

/** Simplified comment for UI form. */
export interface VpcrCommentDraft {
  readonly filePath: string;
  readonly targetType: VpcrTargetType;
  readonly startLine: number;
  readonly endLine: number;
  readonly side: VpcrSide;
  readonly prPart: VpcrPrPart | null;
  readonly branchRole: VpcrBranchRole | null;
  readonly severity: VpcrSeverity;
  readonly body: string;
  readonly suggestedFix: string | null;
}

/** Form state for VPCR authoring. */
export interface VpcrAuthoringForm {
  readonly title: string;
  readonly statement: string;
  readonly language: string;
  readonly contentLanguage: string;
  readonly pullRequest: VpcrPullRequest;
  readonly conventions: readonly string[];
  readonly files: readonly VpcrFileInput[];
}

/** Form state for VPCR submission. */
export interface VpcrSubmissionForm {
  readonly summary: string;
  readonly decision: VpcrDecision;
  readonly comments: readonly VpcrCommentDraft[];
}
