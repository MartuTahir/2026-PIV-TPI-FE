/** llm-service OpenAPI credit projections, after the global camelCase interceptor. */
export interface CreditAmount {
  credits: string;
  exactCredits: string;
}

/** Available only in authorized professor and ADMIN projections. */
export interface AdminCreditAmount extends CreditAmount {
  usd: string;
}

export interface CreditPolicy {
  unit: 'CREDITS';
  version: 'CREDITS_V1';
  factor: '100000';
  exactScale: 3;
  rounding: { available: 'FLOOR'; amounts: 'DOWN'; debt: 'CEILING' };
  explanation: string;
}

export interface StudentCreditBalance {
  allocated: CreditAmount;
  consumed: CreditAmount;
  reserved: CreditAmount;
  available: CreditAmount;
  debt: CreditAmount;
  commitmentShortfall: CreditAmount;
}

export interface StudentCreditTotals {
  historicalConsumption: CreditAmount;
  settledConsumption: CreditAmount;
  topUps: CreditAmount;
  settlementAdjustments: CreditAmount | null;
}

export interface CreditFinancialQuality {
  hasEstimatedSettlements: boolean;
  hasPartialSettlements: boolean;
  pendingAttempts: number;
  adjustmentBreakdownAvailable: boolean;
  historicalCoverage: string;
}

export interface CreditAvailability {
  scope: 'SYSTEM_PAID_ASSISTANCE';
  budgetMode: 'OFF' | 'OBSERVE' | 'ENFORCE';
  initializationStatus: 'UNINITIALIZED' | 'PENDING_POOL' | 'READY';
  status:
    | 'NOT_ENFORCED'
    | 'INITIALIZATION_REQUIRED'
    | 'PENDING_COURSE_POOL'
    | 'INSUFFICIENT_BUDGET'
    | 'CHECK_ON_REQUEST';
}

export interface CreditPhysicalUsage {
  from: string;
  to: string;
  recordedAttempts: number;
  tokensIn: number | null;
  tokensOut: number | null;
  tokensTotal: number | null;
  knownTokensIn: number;
  knownTokensOut: number;
  knownTokensTotal: number;
  partialAttempts: number;
  unknownAttempts: number;
  pendingAttempts: number;
  hasEstimates: boolean;
  hasLegacyUsage: boolean;
}

export interface StudentCreditSummary {
  courseCohortId: string;
  asOf: string;
  policy: CreditPolicy;
  balance: StudentCreditBalance;
  recordedTotals: StudentCreditTotals;
  financialQuality: CreditFinancialQuality;
  availability: CreditAvailability;
  physicalUsage: CreditPhysicalUsage;
}

export type CreditDirection = 'CREDIT' | 'DEBIT' | 'NONE' | 'NOT_POSTED';
export type CreditHistoryView = 'MOVEMENTS' | 'RESERVATIONS';
export type CreditReservationState =
  'OPEN' | 'CLOSED' | 'HELD' | 'NO_RETAINED_BALANCE' | 'EXPOSED' | 'CONFIRMED' | 'RELEASED';

export interface StudentCreditReservation {
  original: CreditAmount;
  currentHeld: CreditAmount;
  releasedAmount: CreditAmount | null;
  closedAt: string | null;
  coverage: string;
  state: CreditReservationState | null;
}

export interface StudentCreditMovement {
  id: string;
  kind: string;
  occurredAt: string;
  direction: CreditDirection;
  postedDelta: CreditAmount | null;
  reservation: StudentCreditReservation | null;
  quality: string;
  late: boolean;
  relatedAttemptId: string | null;
  /**
   * AI domain that caused the movement, as the service recorded it (OpenAPI 4.45.0): `tutor`,
   * `agent`, `rag`… or `unattributed`; null for allocations, top-ups and the opening.
   */
  domain: string | null;
}

export interface StudentCreditHistory {
  courseCohortId: string;
  view: CreditHistoryView;
  asOf: string;
  policy: CreditPolicy;
  items: StudentCreditMovement[];
  coverage: Record<string, string>;
  nextCursor: string | null;
}
