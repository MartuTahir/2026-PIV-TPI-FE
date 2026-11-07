/**
 * Manual coin adjustments of the whole organization, for the audit screen of the ADMIN.
 *
 * PROPOSED CONTRACT: Accounting has no organization-wide list of manual adjustments yet (only the
 * movements of one cohort). The endpoint below is the one asked in the backend issue; until it
 * exists the tab answers 404 and says so. One entry per student: an adjustment to 30 students is
 * 30 entries that share the `grantId`.
 */

/** Rows per page of the tab, the standard of a list. */
export const COIN_GRANTS_AUDIT_PAGE_SIZE = 10;

export type CoinGrantEntryOperation = 'CREDIT' | 'DEBIT';

/** One ledger entry of a manual adjustment, as Accounting answers it (read in camelCase). */
export interface CoinGrantEntryDto {
  ledgerEntryId: string;
  grantId: string;
  courseId: string;
  studentId: string;
  operation: CoinGrantEntryOperation;
  /** Signed: positive when it credits, negative when it debits. */
  amount: number;
  /** Code of the concept, e.g. `CLASS_PARTICIPATION`. */
  concept: string;
  /** What the student read: the label of the concept. */
  conceptLabel: string | null;
  /** Text written with "Otro motivo"; null with any other concept. */
  reason: string | null;
  /** Person who made the adjustment. */
  requestedBy: string;
  /** `PROFESSOR` or `ADMIN`. */
  requestedByRole: string | null;
  createdDatetime: string;
  /** Voided entries stay: a compensating entry undoes them and they are marked. */
  voided: boolean;
  voidedDatetime: string | null;
  voidedBy: string | null;
}

/** Page of `GET /accounting/coin-grants/entries`, as every Accounting page. */
export interface CoinGrantEntriesPage {
  content: CoinGrantEntryDto[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Filters of the tab; an empty one does not filter. */
export interface CoinGrantsAuditQuery {
  courseId: string;
  requestedBy: string;
  studentId: string;
  /** ISO-8601 with zone, inclusive; empty for no lower bound. */
  from: string;
  /** ISO-8601 with zone, exclusive; empty for no upper bound. */
  to: string;
  page: number;
  pageSize: number;
}

/**
 * A day and time of the period filter (`yyyy-MM-ddTHH:mm`, local) as Accounting takes it: an
 * instant with its zone. Empty stays empty.
 */
export function toZonedInstant(local: string): string {
  if (!local) return '';
  const instant = new Date(local);
  return Number.isNaN(instant.getTime()) ? '' : instant.toISOString();
}
