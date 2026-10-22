/** How the llm-service enforces the individual AI budget in a course. */
export type AiBudgetEnforcement = 'ENFORCE' | 'OBSERVE' | 'OFF';

/**
 * `GET /llm/me/ai-economic-balance?course_cohort_id=` once the case converter ran. The service
 * sends every amount as a decimal string (USD), so no precision is lost on the wire.
 */
export interface BackendAiEconomicBalance {
  courseCohortId: string;
  studentId: string;
  allocatedUsd: string;
  historicalDebitUsd: string;
  settledUsd: string;
  reservedUsd: string;
  availableUsd: string;
  initializationStatus: string;
  enforcement: AiBudgetEnforcement;
  allocationVersion?: string | null;
  queriedAt?: string | null;
}

/** AI budget of a student in one course, with the amounts as numbers for the dashboards. */
export interface AiEconomicBalance {
  courseCohortId: string;
  studentId: string;
  /** USD granted to the student in the course. */
  allocatedUsd: number | null;
  /** USD spent before the budget was enforced. */
  historicalDebitUsd: number | null;
  /** USD already settled by the provider. */
  settledUsd: number | null;
  /** USD held by calls still in flight. */
  reservedUsd: number | null;
  /** USD the student can still spend. */
  availableUsd: number | null;
  initializationStatus: string;
  enforcement: AiBudgetEnforcement;
  /** ISO timestamp of the read; absent when the service did not send it. */
  queriedAt: string | null;
}

/**
 * Amount sent as a decimal string, as a number. A value that is not a finite number is `null`,
 * never `0`: a budget that could not be read must not look like an empty one.
 *
 * @param value decimal string such as `"12.500000"`.
 * @returns the number, or `null` when it cannot be read.
 */
export function toUsdAmount(value: string | null | undefined): number | null {
  if (value === null || value === undefined || value.trim() === '') {
    return null;
  }
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

/**
 * Translates the wire model into the one the dashboards use.
 *
 * @param dto balance as the llm-service sends it.
 * @returns the balance with numeric amounts.
 */
export function toAiEconomicBalance(dto: BackendAiEconomicBalance): AiEconomicBalance {
  return {
    courseCohortId: dto.courseCohortId,
    studentId: dto.studentId,
    allocatedUsd: toUsdAmount(dto.allocatedUsd),
    historicalDebitUsd: toUsdAmount(dto.historicalDebitUsd),
    settledUsd: toUsdAmount(dto.settledUsd),
    reservedUsd: toUsdAmount(dto.reservedUsd),
    availableUsd: toUsdAmount(dto.availableUsd),
    initializationStatus: dto.initializationStatus,
    enforcement: dto.enforcement,
    queriedAt: dto.queriedAt ?? null,
  };
}
