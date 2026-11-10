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
  /** True when the console user is the requester: they never resolve their own request. */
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

/** Whether the database is registered with the AAIP; the number itself is in the profile. */
export type AaipStatus = 'REGISTERED' | 'NOT_REGISTERED';

export interface PrivacyOverview {
  readonly profile: PrivacyProfile;
  readonly aaipStatus?: AaipStatus;
  readonly openRequests: number;
  readonly terms: readonly Term[];
}

export interface PublicTerms {
  readonly organizationSlug: string;
  readonly profile: PrivacyProfile;
  readonly aaipStatus?: AaipStatus;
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
  /** Ids of proofs already uploaded (up to 10); in a rectification the item carries its own. */
  readonly evidenceIds?: readonly string[];
  readonly confirmation: StrongConfirmation;
}

/** What the back end answers to an uploaded proof. */
export interface EvidenceUploaded {
  readonly evidenceId: string;
}

/** A proof attached to a request, as the resolver lists it; the file needs the elevation. */
export interface EvidenceFile {
  readonly id: string;
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly attachedAt: string;
}

/** A data point to correct (`RectificationItemBody`). `evidenceRef` is the id of an uploaded proof. */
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
  /** Null while the institution has no template of its own (status `DEFAULTS`). */
  readonly templateId: string | null;
  readonly version: number | null;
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

// ---- inventory, preview and executions (PR 3 contract) -----------------------------------

export interface InventoryEntry {
  readonly dataKey: string;
  readonly service: string;
  readonly section?: string;
  readonly category: string;
  readonly action: string;
  readonly termDays: number | null;
  readonly recipients?: string | null;
  readonly integrated: boolean;
  readonly blockedByHold: boolean;
}

export interface InventoryHold {
  readonly id: string;
  readonly status: string;
  readonly reasonCode: string;
}

/** What the advisor proposes to decide, with the reasons, from the inventory and the holds. */
export interface Proposal {
  readonly decision: string;
  readonly norm?: string | null;
  readonly reasons: readonly string[];
}

export interface Inventory {
  readonly requestId: string;
  readonly entries: readonly InventoryEntry[];
  readonly holds: readonly InventoryHold[];
  readonly proposal?: Proposal | null;
}

export type PreviewLineStatus = 'COUNTED' | 'NO_PREVIEW' | 'PENDING_INTEGRATION';

/** A dry run: how many rows each service would touch. It changes nothing. */
export interface PreviewLine {
  readonly service: string;
  readonly category: string;
  readonly target: string;
  readonly rows: number;
  readonly status: string;
}

export interface Preview {
  readonly requestId: string;
  readonly lines: readonly PreviewLine[];
}

export type ExecutionStatusCode =
  'OPEN' | 'ATTENTION' | 'BLOCKED_BY_HOLD' | 'COMPLETED' | 'SUPERSEDED';

/** The answer of one expected service; `id` is `<executionId>:<service>:<phase>`. */
export interface ExecutionResponse {
  readonly id: string;
  readonly service: string;
  readonly phase: string;
  readonly status: string;
  readonly results?: string | null;
  readonly receivedAt?: string | null;
  readonly justified: boolean;
}

export interface Execution {
  readonly id: string;
  readonly type: string;
  readonly status: string;
  readonly supersedesId?: string | null;
  readonly expectedServices: readonly string[];
  readonly pendingIntegration: readonly string[];
  readonly resendCount: number;
  readonly lastSentAt?: string | null;
  readonly openedAt?: string | null;
  readonly responses: readonly ExecutionResponse[];
}

export interface Justification {
  readonly code: string;
  readonly note: string;
}

export interface TemplateVersion {
  readonly version: number;
  readonly status: string;
  readonly createdBy?: string | null;
  readonly publishedAt?: string | null;
}

export interface TemplateDiff {
  readonly from: number;
  readonly to: number;
  readonly changes: Readonly<Record<string, { readonly from: unknown; readonly to: unknown }>>;
}

export type ServiceStatus = 'ENABLED' | 'PENDING_INTEGRATION' | 'DISABLED';

export interface ExpectedService {
  readonly service: string;
  readonly status: string;
  readonly flows: readonly string[];
  readonly responseTimeoutHours?: number | null;
  readonly updatedAt?: string | null;
}

export interface RestoreRun {
  readonly id: string;
  readonly status: string;
  readonly startedBy?: string | null;
  readonly startedAt: string;
  readonly finishedAt?: string | null;
  readonly reapplied?: number | null;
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
