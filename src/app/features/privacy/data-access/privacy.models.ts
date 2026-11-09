/**
 * Wire models of the privacy (ARCO) API of tpi-users, in camelCase: the global case-converter
 * interceptor translates the snake_case wire. The contract is `docs/privacy/openapi-privacy.json`
 * of tpi-users (branches `feature/privacy-requests` and `feature/privacy-erasure`). Types marked
 * `TODO(PR 3)` are provisional and mocked: they have no endpoint in the contract yet.
 */

export const REQUEST_TYPES = [
  'ACCESS',
  'RECTIFICATION',
  'UPDATE',
  'ERASURE',
  'OBJECTION',
  'OBJECTION_LIFT',
  'RESTRICTION',
] as const;
export type PrivacyRequestType = (typeof REQUEST_TYPES)[number];

export const REQUESTER_TYPES = ['SELF', 'LEGAL_REPRESENTATIVE', 'ATTORNEY', 'HEIR'] as const;
export type RequesterType = (typeof REQUESTER_TYPES)[number];

export const RESPONSE_CHANNELS = ['SCREEN', 'EMAIL', 'OFFICIAL_CHANNEL'] as const;
export type ResponseChannel = (typeof RESPONSE_CHANNELS)[number];

export const REQUEST_STATUSES = [
  'RECEIVED',
  'IDENTITY_VERIFIED',
  'IN_REVIEW',
  'APPROVED',
  'IN_EXECUTION',
  'CONFIRMED_BY_ALL',
  'INFORMED',
  'REJECTED',
  'FAILED',
  'CANCELLED',
] as const;
export type PrivacyRequestStatus = (typeof REQUEST_STATUSES)[number];

/** Statuses that close a request: only these stop the deadline clock of the inbox. */
export const CLOSED_STATUSES: readonly PrivacyRequestStatus[] = [
  'INFORMED',
  'REJECTED',
  'FAILED',
  'CANCELLED',
];

export type ResolutionTier = 'ORGANIZATION' | 'PLATFORM' | 'PLATFORM_PEER';
export type PrivacyDecision = 'APPROVE' | 'APPROVE_PARTIAL' | 'REJECT';
export type PrivacyScope = 'admin' | 'platform';
export type DataCategory = 'A' | 'B' | 'C' | 'D';

/** Password plus a fresh second-factor code; `typedScope` only for irreversible actions. */
export interface StrongConfirmation {
  readonly password: string;
  readonly twoFactorCode: string;
  readonly typedScope?: string;
}

export interface TimelineEntry {
  readonly event: string;
  readonly fromStatus?: string | null;
  readonly toStatus?: string | null;
  readonly actorRole?: string | null;
  readonly at: string;
}

export interface DataRequest {
  readonly id: string;
  readonly number: string;
  readonly type: PrivacyRequestType;
  readonly status: PrivacyRequestStatus;
  readonly requesterType?: RequesterType;
  readonly channel?: string;
  readonly responseChannel?: ResponseChannel;
  readonly resolutionTier?: ResolutionTier;
  readonly locale?: string;
  readonly declaredReceivedAt?: string;
  readonly dueAt?: string;
  readonly warningAt?: string;
  readonly overdue?: boolean;
  readonly decision?: PrivacyDecision | null;
  readonly decisionNorm?: string | null;
  readonly scopeDataKeys?: string | null;
  readonly createdAt: string;
  readonly timeline?: readonly TimelineEntry[];
  /** TODO(PR 3): true when the console user is the requester; the row action is disabled. */
  readonly isOwn?: boolean;
}

export interface Page<T> {
  readonly content: readonly T[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export interface Term {
  readonly dataKey: string;
  readonly termDays?: number | null;
  readonly triggerEvent?: string | null;
  readonly action?: string | null;
  readonly category?: string | null;
}

export interface PrivacyProfile {
  readonly role?: string;
  readonly legalName?: string | null;
  readonly address?: string | null;
  readonly dataContact?: string | null;
  readonly aaipRegistration?: string | null;
}

export interface PrivacyOverview {
  readonly profile: PrivacyProfile;
  readonly aaipNotice?: string;
  readonly openRequests: number;
  readonly terms: readonly Term[];
}

export interface PublicTerms {
  readonly organizationSlug: string;
  readonly profile: PrivacyProfile;
  readonly aaipNotice?: string;
  readonly terms: readonly Term[];
}

export interface CreateRequestBody {
  readonly type: PrivacyRequestType;
  readonly requesterType?: RequesterType;
  readonly scopeDataKeys?: readonly string[];
  readonly reason?: string;
  readonly responseChannel?: ResponseChannel;
  /** One item per data point to correct; required in RECTIFICATION and UPDATE. */
  readonly items?: readonly RectificationItem[];
  readonly confirmation: StrongConfirmation;
}

/** A data point to correct (`RectificationItemBody`). `evidenceRef` is a note about the proof. */
export interface RectificationItem {
  readonly dataKey: string;
  readonly fieldName: string;
  readonly newValue: string;
  readonly evidenceRef?: string;
}

export interface IntakeBody extends CreateRequestBody {
  readonly userId: string;
  readonly declaredReceivedAt?: string;
  readonly contact?: string;
}

export interface IdentityBlock {
  readonly userId: string;
  readonly firstNames?: string;
  readonly lastNames?: string;
  readonly email?: string;
  readonly legajo?: string;
}

export interface AdminRequestDetail {
  readonly request: DataRequest;
  readonly identity?: IdentityBlock | null;
  readonly canAct: boolean;
  readonly elevated: boolean;
}

export interface InboxSummary {
  readonly byStatus: Readonly<Record<string, number>>;
  readonly overdue: number;
}

export interface PrivacyTask {
  readonly id: string;
  readonly taskType: string;
  readonly referenceId?: string;
  readonly status: string;
  readonly urgent: boolean;
  readonly dueAt?: string;
  readonly createdAt: string;
}

export interface TasksResponse {
  readonly openCount: number;
  readonly tasks: readonly PrivacyTask[];
}

export interface AuditEntry {
  readonly seq: number;
  readonly action: string;
  readonly actorId?: string;
  readonly subjectUserId?: string;
  readonly scope?: string;
  readonly outcome?: string;
  readonly createdAt: string;
}

export interface ChainVerification {
  readonly chain: string;
  readonly intact: boolean;
  readonly entries: number;
  readonly brokenAtSeq?: number | null;
}

export interface CalendarDay {
  readonly day: string;
  readonly description: string;
}

export interface RetentionTemplate {
  readonly templateId: string;
  readonly version: number;
  readonly status: string;
  readonly needsSecondApproval: boolean;
  readonly terms: readonly Term[];
}

export interface Floor {
  readonly category: string;
  readonly minDays?: number | null;
  readonly recommendedDays?: number | null;
}

export interface Elevation {
  readonly expiresAt: string;
}

export interface DecisionBody {
  readonly decision: PrivacyDecision;
  readonly norm?: string;
  readonly justification?: string;
  readonly scopeDataKeys?: readonly string[];
  readonly confirmation: StrongConfirmation;
}

export interface InboxQuery {
  readonly status?: string;
  readonly page: number;
  readonly size: number;
}

// ---- TODO(PR 3): provisional types, mocked until the PR 3 OpenAPI is stable ----------------

export type MicroState =
  'PENDING' | 'EXECUTED' | 'PARTIAL' | 'BLOCKED_BY_HOLD' | 'NOT_APPLICABLE' | 'ERROR' | 'TIMED_OUT';

/** TODO(PR 3): response of one expected service for an execution. */
export interface ExecutionResponse {
  readonly service: string;
  readonly phase: 'EXECUTION' | 'EXPIRY';
  readonly state: MicroState;
  readonly counts?: Readonly<Record<string, number>>;
  readonly justified?: boolean;
}

/** TODO(PR 3): execution of an approved request. */
export interface ExecutionStatus {
  readonly executionId: string;
  readonly closing: boolean;
  readonly responses: readonly ExecutionResponse[];
  readonly externalRecipients: readonly { readonly name: string; readonly notified: boolean }[];
  readonly deliveryRegistered: boolean;
}

/** TODO(PR 3): inventory row of a micro with the advisor's proposed decision. */
export interface InventoryItem {
  readonly service: string;
  readonly dataKey: string;
  readonly category: DataCategory;
  readonly proposedAction: string;
  readonly termDays: number | null;
  readonly unclassified?: boolean;
  readonly blockedByHold?: boolean;
}

export interface AppliedTerm {
  readonly dataKey: string;
  readonly category: DataCategory;
  readonly action: string;
  readonly termDays: number | null;
}

/** The functions a person may object to at once; any other objection goes through a request. */
export const SEEDED_OBJECTIONS = [
  'STUDY_RHYTHM',
  'RANKING_VISIBILITY',
  'NON_ESSENTIAL_NOTIFICATIONS',
] as const;
export type SeededObjection = (typeof SEEDED_OBJECTIONS)[number];

export interface Objection {
  readonly functionCode: string;
  readonly active: boolean;
  readonly updatedAt?: string | null;
}

/** Single source of truth of the AI transfer; starts without consent. */
export interface AiConsent {
  readonly granted: boolean;
  readonly updatedAt?: string | null;
}

/** The states a hold goes through; the wire carries the code as text. */
export type HoldStatus = 'PLACING' | 'ACTIVE' | 'RELEASED';

/** A hold is ACTIVE only when every expected service acknowledged it; until then it is PLACING. */
export interface RetentionHold {
  readonly id: string;
  readonly userId: string;
  readonly reasonCode: string;
  readonly status: string;
  readonly expectedServices: readonly string[];
  readonly acknowledged: readonly string[];
  readonly placedAt?: string;
  readonly activatedAt?: string | null;
  readonly releasedAt?: string | null;
}

export interface HoldRequest {
  readonly id: string;
  readonly service: string;
  readonly userId?: string;
  readonly reasonCode: string;
  readonly status: string;
  readonly holdId?: string | null;
  readonly requestedAt?: string;
  readonly expiresAt?: string | null;
}

export interface BatchMember {
  readonly userId: string;
  readonly status?: string;
  readonly requestId?: string | null;
  readonly detail?: string | null;
  readonly underHold?: boolean;
}

/** Always needs two different approvers, then a quarantine, and only then it runs. */
export interface DataBatch {
  readonly id: string;
  readonly number: string;
  readonly kind?: string;
  readonly status: string;
  readonly approvals: number;
  readonly approvalsRequired: number;
  readonly members: readonly BatchMember[];
  readonly quarantineUntil?: string | null;
  readonly executedAt?: string | null;
}

export interface InactiveAccount {
  readonly userId: string;
  readonly lastLogin?: string | null;
}

export interface SweepResult {
  readonly dryRun: boolean;
  readonly counts: Readonly<Record<string, number>>;
}

export interface RestoreResult {
  readonly reapplied: number;
}

export interface TruncateResult {
  readonly removed: number;
}

/** Identity unsealed on a legal cause (`RevealedIdentityResponse`). */
export interface SealedIdentityReveal {
  readonly identity: IdentityBlock;
  readonly retainUntil?: string;
}
