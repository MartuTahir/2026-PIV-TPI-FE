import type {
  AdminCreditAmount,
  CreditAvailability,
  CreditDirection,
  CreditFinancialQuality,
  CreditPhysicalUsage,
  CreditPolicy,
  CreditReservationState,
} from '../../../../../shared/ai-credits/data-access/ai-credit.models';

/**
 * Models of the ADMIN credit reads of the llm-service (Tema 07), under `/api/llm/admin/consumption`:
 * `credit-policy`, `credits`, `credits/history` and `calls` (OpenAPI 4.27.0, schemas
 * `AdminCreditPolicy`, `AdminCreditSummary`, `AdminCreditHistory` and `CreditPhysicalCallPage`).
 *
 * The wire is snake_case; `caseConverterInterceptor` turns the keys into camelCase, so these models
 * are camelCase. Amounts, exact credits and the factor are decimal strings: the screen shows them as
 * they arrive and never converts, adds or rounds them. The financial amounts of the balance and the
 * totals are required by the contract; only the fields the OpenAPI marks nullable are nullable here.
 */

/** Views of the ADMIN history. `EVENTS` exists only for ADMIN. */
export const ADMIN_CREDIT_HISTORY_VIEWS = ['MOVEMENTS', 'RESERVATIONS', 'EVENTS'] as const;

/** One view of the ADMIN history. */
export type AdminCreditHistoryView = (typeof ADMIN_CREDIT_HISTORY_VIEWS)[number];

/** Rows per page the screen asks for: the contract default (range 1–100). */
export const ADMIN_CREDIT_PAGE_LIMIT = 20;

/** Policy of the conversion, with the formula and units only ADMIN reads. Not editable. */
export interface AdminCreditPolicy extends CreditPolicy {
  sourceUnit: 'USD';
  targetUnit: 'CREDITS';
  formula: string;
  editable: false;
  effectiveFrom: string | null;
  historicalRepresentation: 'DERIVED_WITH_CREDITS_V1';
}

/** Current balance of one account, in USD, credits and exact credits. */
export interface AdminCreditBalance {
  allocated: AdminCreditAmount;
  consumed: AdminCreditAmount;
  reserved: AdminCreditAmount;
  available: AdminCreditAmount;
  debt: AdminCreditAmount;
  commitmentShortfall: AdminCreditAmount;
}

/** Totals the ledger recorded. `settlementAdjustments` is null when there is no breakdown. */
export interface AdminCreditTotals {
  historicalConsumption: AdminCreditAmount;
  settledConsumption: AdminCreditAmount;
  topUps: AdminCreditAmount;
  settlementAdjustments: AdminCreditAmount | null;
}

/**
 * One student account in one course. The period only filters `physicalUsage`: `balance` and
 * `recordedTotals` are current, not the balance at the end of the period.
 */
export interface AdminCreditSummary {
  courseCohortId: string;
  studentId: string;
  asOf: string;
  policy: CreditPolicy;
  balance: AdminCreditBalance;
  recordedTotals: AdminCreditTotals;
  financialQuality: CreditFinancialQuality;
  availability: CreditAvailability;
  physicalUsage: CreditPhysicalUsage;
}

/** Who or what produced a record, when the service registered it. */
export interface CreditAdministrativeOrigin {
  source: string;
  actorId: string | null;
  relatedOperationId: string | null;
  requestId: string | null;
  traceparent: string | null;
}

/** A reservation as the ledger holds it now; `releasedAmount` is null without a release journal. */
export interface AdminCreditReservation {
  original: AdminCreditAmount;
  currentHeld: AdminCreditAmount;
  releasedAmount: AdminCreditAmount | null;
  closedAt: string | null;
  coverage: string;
  state: CreditReservationState | null;
}

/**
 * One row of the history. `id` is opaque (it may carry a prefix such as `entry:`). A reservation has
 * `postedDelta: null` and `direction: NOT_POSTED`; an event describes a transition: neither is a charge.
 */
export interface AdminCreditMovement {
  id: string;
  kind: string;
  occurredAt: string;
  direction: CreditDirection;
  postedDelta: AdminCreditAmount | null;
  reservation: AdminCreditReservation | null;
  quality: string;
  late: boolean;
  relatedAttemptId: string | null;
  origin: CreditAdministrativeOrigin;
}

/** One page of the history of an account. There is no total: `nextCursor` null ends it. */
export interface AdminCreditHistory {
  courseCohortId: string;
  studentId: string;
  view: AdminCreditHistoryView;
  asOf: string;
  policy: CreditPolicy;
  items: AdminCreditMovement[];
  coverage: Record<string, string>;
  nextCursor: string | null;
}

/** Tokens of one attempt; null is unknown, never zero. */
export interface CreditCallUsage {
  inputTokens: number | null;
  outputTokens: number | null;
  quality: string;
}

/** Price snapshot applied to the attempt; not the current price nor an approved one. */
export interface CreditAppliedPrice {
  inputUsdPer1k: string;
  outputUsdPer1k: string;
  source: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  verificationStatus: 'NOT_RECORDED';
}

/** Physical cost of the attempt; `usd` null is unknown. */
export interface CreditPhysicalCost {
  usd: string | null;
  quality: string;
}

/** Statuses of the link between an attempt and a student charge. */
export type CreditFinancialLinkStatus =
  'UNLINKED' | 'LOGICAL_ONLY' | 'NON_STUDENT_ACCOUNT' | 'LINKED';

/** What the ledger charged for the attempt, if anything is linked to it. */
export interface CreditFinancialLink {
  status: CreditFinancialLinkStatus;
  settlementMode: string | null;
  financialStudentId: string | null;
  postedStudentCharge: AdminCreditAmount | null;
  settlementCount: number;
}

/**
 * One physical attempt from the durable call log. The credential scope does not say who pays and
 * the domain is open: a value the screen does not know is kept and shown with a fallback label.
 */
export interface CreditPhysicalCall {
  attemptId: string;
  occurredAt: string;
  provider: string;
  model: string;
  deploymentId: string | null;
  attemptSequence: number | null;
  domain: string;
  courseCohortId: string | null;
  attributedUserId: string | null;
  credentialScope: string | null;
  usage: CreditCallUsage;
  appliedPrice: CreditAppliedPrice | null;
  physicalCost: CreditPhysicalCost;
  financialLink: CreditFinancialLink;
  origin: CreditAdministrativeOrigin;
  outcome: string;
  attemptState: string;
}

/** One page of physical attempts. There is no total: `nextCursor` null ends it. */
export interface CreditPhysicalCallPage {
  asOf: string;
  policy: CreditPolicy;
  items: CreditPhysicalCall[];
  coverage: Record<string, string>;
  nextCursor: string | null;
}

/** Inclusive UTC days `YYYY-MM-DD`. The screen sends both or neither, never an empty string. */
export interface AdminCreditRange {
  from?: string;
  to?: string;
}

/** The account the reads are about: the contract needs the course and the student together. */
export interface AdminCreditAccount {
  courseCohortId: string;
  studentId: string;
}

/** Query of the account summary. */
export type AdminCreditSummaryQuery = AdminCreditAccount & AdminCreditRange;

/** Query of one view of the history; without dates it reads the whole reconstructible history. */
export interface AdminCreditHistoryQuery extends AdminCreditAccount, AdminCreditRange {
  view: AdminCreditHistoryView;
  attemptId?: string;
  operationId?: string;
}

/**
 * Query of the physical attempts. The screen always sends the course and the financial student of
 * the account: `attributedUserId` is a different filter and is not a replacement for it.
 */
export interface AdminCreditCallsQuery extends AdminCreditRange {
  courseCohortId?: string;
  financialStudentId?: string;
  attributedUserId?: string;
  domain?: string;
  provider?: string;
  model?: string;
  deploymentId?: string;
  attemptId?: string;
  operationId?: string;
}
