import type {
  AdminCreditAmount,
  CreditAvailability,
  CreditDirection,
  CreditFinancialQuality,
  CreditHistoryView,
  CreditPhysicalUsage,
  CreditPolicy,
  StudentCreditBalance,
  StudentCreditReservation,
  StudentCreditTotals,
} from '../../../shared/ai-credits/data-access/ai-credit.models';

/** Exact llm-service professor projections after the global case converter. */
export type ProfessorCreditBalance = { [K in keyof StudentCreditBalance]: AdminCreditAmount };
export type ProfessorCreditTotals = {
  [K in keyof StudentCreditTotals]: K extends 'settlementAdjustments'
    ? AdminCreditAmount | null
    : AdminCreditAmount;
};
export interface CourseCreditCosts {
  costUsd: string | null;
  knownCostUsd: string;
  reportedAttempts: number;
  estimatedCostAttempts: number;
  unknownCostAttempts: number;
}
export interface CourseCreditPhysicalStats {
  usage: CreditPhysicalUsage;
  costs: CourseCreditCosts;
}
export interface CourseCreditGroup {
  key: string | null;
  totals: CourseCreditPhysicalStats;
}
export interface CourseCreditPhysicalReport {
  totals: CourseCreditPhysicalStats;
  domains: CourseCreditGroup[];
  timeseries: CourseCreditGroup[];
}
export interface CourseCreditFinance {
  studentAccounts: number;
  balance: ProfessorCreditBalance;
  recordedTotals: ProfessorCreditTotals;
  financialQuality: CreditFinancialQuality;
}
export interface ProfessorCreditSummary {
  courseCohortId: string;
  asOf: string;
  policy: CreditPolicy;
  financial: CourseCreditFinance;
  physical: CourseCreditPhysicalReport;
}
export interface ProfessorCreditStudent {
  courseCohortId: string;
  asOf: string;
  policy: CreditPolicy;
  studentId: string;
  balance: ProfessorCreditBalance;
  recordedTotals: ProfessorCreditTotals;
  financialQuality: CreditFinancialQuality;
  availability: CreditAvailability;
  physical: CourseCreditPhysicalReport;
}
export interface ProfessorCreditStudentPage {
  courseCohortId: string;
  asOf: string;
  policy: CreditPolicy;
  items: ProfessorCreditStudent[];
  unconfirmedCandidates: number;
  nextCursor: string | null;
  coverage: Record<string, string>;
}
export interface ProfessorCreditReservation extends Omit<
  StudentCreditReservation,
  'original' | 'currentHeld' | 'releasedAmount'
> {
  original: AdminCreditAmount;
  currentHeld: AdminCreditAmount;
  releasedAmount: AdminCreditAmount | null;
}
export interface ProfessorCreditMovement {
  studentId: string;
  domain: string | null;
  id: string;
  kind: string;
  occurredAt: string;
  direction: CreditDirection;
  postedDelta: AdminCreditAmount | null;
  reservation: ProfessorCreditReservation | null;
  quality: string;
  late: boolean;
  relatedAttemptId: string | null;
}
export interface ProfessorCreditHistory {
  courseCohortId: string;
  asOf: string;
  policy: CreditPolicy;
  studentId: string | null;
  view: CreditHistoryView;
  items: ProfessorCreditMovement[];
  coverage: Record<string, string>;
  nextCursor: string | null;
}
export type CreditGranularity = 'day' | 'week' | 'month';
/** The subject scopes client invalidation only; authorization is always server-side. */
export interface CourseCreditScope {
  subjectId: string;
  cohortId: string;
  from?: string;
  to?: string;
}
export interface CourseCreditQuery extends CourseCreditScope {
  granularity: CreditGranularity;
}
export interface CourseCreditStudentQuery extends CourseCreditQuery {
  studentId: string;
}
export interface CourseCreditHistoryQuery extends CourseCreditScope {
  studentId?: string;
  view: CreditHistoryView;
}
