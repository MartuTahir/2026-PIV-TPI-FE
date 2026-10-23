import type { DecimalUsd } from '../../admin/slices/17-ai-consumption/data-access/decimal-usd';

/** How the llm-service enforces the individual AI budget in a course. */
export type AiBudgetEnforcement = 'ENFORCE' | 'OBSERVE' | 'OFF';

/** Initialization states of the student's budget the llm-service sends today (`IndividualBudgetPort`). */
export const KNOWN_AI_BUDGET_INITIALIZATIONS = ['UNINITIALIZED', 'PENDING_POOL', 'READY'] as const;

/**
 * Initialization of the student's budget: the account is `UNINITIALIZED`, waits for the course pool
 * (`PENDING_POOL`) or is `READY`; only a `READY` budget has amounts worth drawing. Typed as `string`
 * on purpose: the service may add states before the front knows them, so a screen that branches on
 * this must keep a default branch (see `KNOWN_AI_BUDGET_INITIALIZATIONS`).
 */
export type AiBudgetInitialization = string;

/**
 * `GET /llm/me/ai-economic-balance?course_cohort_id=` once the case converter ran. Unlike Roadmap,
 * the llm-service sends a bare body (no `ApiResponse` envelope), and every amount as a decimal
 * string (USD), so no precision is lost on the wire.
 */
export interface BackendAiEconomicBalance {
  courseCohortId: string;
  studentId: string;
  allocatedUsd: DecimalUsd;
  historicalDebitUsd: DecimalUsd;
  settledUsd: DecimalUsd;
  reservedUsd: DecimalUsd;
  availableUsd: DecimalUsd;
  initializationStatus: AiBudgetInitialization;
  enforcement: AiBudgetEnforcement;
  allocationVersion?: string | null;
  queriedAt?: string | null;
}

/**
 * AI budget of a student in one course. The amounts stay `DecimalUsd` strings, the same
 * convention as the AI consumption screens of Tema 12 (`decimal-usd.ts`), and keep every decimal
 * the llm-service sends (`EconomicMoney` writes eight, for example `"5.00000000"`).
 *
 * A dashboard that needs a number to draw a bar converts there with `Number(...)`. Do not add or
 * compare these amounts with `sumUsd` or `compareUsd`: those helpers belong to the amounts of
 * Tema 12, truncate to four decimals (`USD_SCALE`) and would treat two amounts that differ by
 * less than 0.0001 USD as equal. There is no exact eight-decimal helper yet; it should arrive
 * together with the move of `decimal-usd.ts` out of the admin slice.
 */
export interface AiEconomicBalance {
  courseCohortId: string;
  studentId: string;
  /** USD granted to the student in the course. */
  allocatedUsd: DecimalUsd | null;
  /** USD spent before the budget was enforced. */
  historicalDebitUsd: DecimalUsd | null;
  /** USD already settled by the provider. */
  settledUsd: DecimalUsd | null;
  /** USD held by calls still in flight. */
  reservedUsd: DecimalUsd | null;
  /** USD the student can still spend. */
  availableUsd: DecimalUsd | null;
  initializationStatus: AiBudgetInitialization;
  enforcement: AiBudgetEnforcement;
  /** Version of the allocation behind the amounts; `null` when the service did not send it. */
  allocationVersion: string | null;
  /** ISO timestamp of the read; `null` when the service did not send it. */
  queriedAt: string | null;
}

/** An amount the service may send: optionally negative, with any number of decimals. */
const DECIMAL_USD_PATTERN = /^-?\d+(\.\d+)?$/;

/**
 * Keeps an amount as the service sent it when it has a decimal shape. Anything else is `null`,
 * never `0`: a budget that could not be read must not look like an empty one.
 *
 * @param value decimal string such as `"12.5000"`.
 * @returns the same string, or `null` when it is missing or not a decimal.
 */
export function toDecimalUsd(value: string | null | undefined): DecimalUsd | null {
  if (value === null || value === undefined) {
    return null;
  }
  const trimmed = value.trim();
  return DECIMAL_USD_PATTERN.test(trimmed) ? trimmed : null;
}

/**
 * Translates the wire model into the one the dashboards use.
 *
 * @param dto balance as the llm-service sends it.
 * @returns the balance with every amount validated and kept exact.
 */
export function toAiEconomicBalance(dto: BackendAiEconomicBalance): AiEconomicBalance {
  return {
    courseCohortId: dto.courseCohortId,
    studentId: dto.studentId,
    allocatedUsd: toDecimalUsd(dto.allocatedUsd),
    historicalDebitUsd: toDecimalUsd(dto.historicalDebitUsd),
    settledUsd: toDecimalUsd(dto.settledUsd),
    reservedUsd: toDecimalUsd(dto.reservedUsd),
    availableUsd: toDecimalUsd(dto.availableUsd),
    initializationStatus: dto.initializationStatus,
    enforcement: dto.enforcement,
    allocationVersion: dto.allocationVersion ?? null,
    queriedAt: dto.queriedAt ?? null,
  };
}
