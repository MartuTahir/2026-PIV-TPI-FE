import { ApiError, httpStatusOf } from '../../../core/models/problem-details.model';

/**
 * Manual coin adjustment of a cohort by its professor (Accounting, `POST .../coin-grants`).
 * Only crediting exists in the backend: the debit tab of the panel waits for its endpoint.
 */
export type CoinAdjustmentMode = 'credit' | 'debit';

export const COIN_ADJUSTMENT_MODES: readonly CoinAdjustmentMode[] = ['credit', 'debit'];

/** Modes the backend takes today. */
export const AVAILABLE_COIN_ADJUSTMENT_MODES: ReadonlySet<CoinAdjustmentMode> = new Set(['credit']);

/** Largest amount Accounting takes: no balance may go over it either. */
export const MAX_COIN_GRANT_AMOUNT = 9_999_999_999.99;

/** Longest reason Accounting stores. */
export const MAX_COIN_GRANT_REASON = 100;

/**
 * Reasons of the combo. Accounting has no catalog of reasons yet, only a free text: the combo
 * stays on "other" and the text is what travels.
 */
export const COIN_ADJUSTMENT_REASONS = ['other'] as const;
export type CoinAdjustmentReason = (typeof COIN_ADJUSTMENT_REASONS)[number];

/** Why a typed amount cannot be sent. */
export type AmountProblem = 'required' | 'format' | 'decimals' | 'positive' | 'tooLarge';

export type ParsedAmount = { value: number } | { problem: AmountProblem };

const AMOUNT_PATTERN = /^(-?)(\d+)(?:[.,](\d*))?$/;

/**
 * Reads the amount the professor typed: comma or point as decimal separator, no thousands
 * separator, more than zero, up to two decimals and not over {@link MAX_COIN_GRANT_AMOUNT}.
 */
export function parseCoinAmount(text: string): ParsedAmount {
  const trimmed = text.trim();
  if (!trimmed) return { problem: 'required' };
  const match = AMOUNT_PATTERN.exec(trimmed);
  if (!match) return { problem: 'format' };
  const [, sign, whole, decimals = ''] = match;
  if (decimals.length > 2) return { problem: 'decimals' };
  const value = Number(`${whole}.${decimals || '0'}`);
  if (sign || value <= 0) return { problem: 'positive' };
  if (value > MAX_COIN_GRANT_AMOUNT) return { problem: 'tooLarge' };
  return { value };
}

export type CoinGrantTarget = 'SINGLE' | 'SELECTED' | 'ALL_ACTIVE';

/** Who receives the grant, as Accounting takes it. */
export interface CoinGrantRecipients {
  target: CoinGrantTarget;
  /** Left out for `ALL_ACTIVE`: Accounting takes the active accounts at the time of the request. */
  studentIds?: string[];
}

/**
 * Recipients from the state of the panel. `allActive` is "select all" checked with no search and
 * nobody unchecked after it: then the backend decides who is active, not the list the panel read.
 */
export function coinGrantRecipients(
  selectedIds: Iterable<string>,
  allActive: boolean,
): CoinGrantRecipients {
  if (allActive) return { target: 'ALL_ACTIVE' };
  const studentIds = [...new Set(selectedIds)];
  return { target: studentIds.length === 1 ? 'SINGLE' : 'SELECTED', studentIds };
}

/** What the panel asks for, before the grant id is attached. */
export interface CoinAdjustmentDraft {
  mode: CoinAdjustmentMode;
  recipients: CoinGrantRecipients;
  /** Students the recipients stand for, to show the count and the total. */
  count: number;
  amount: number;
  reason: string;
}

/** Body of `POST /accounting/courses/{courseId}/coin-grants` (the interceptor sends it in snake_case). */
export interface CoinGrantRequest extends CoinGrantRecipients {
  grantId: string;
  amount: number;
  reason: string;
}

export type CoinGrantSkipReason = 'ACCOUNT_INACTIVE' | 'ACCOUNT_NOT_FOUND';

export interface CoinGrantResponse {
  grantId: string;
  courseId: string;
  amount: number;
  target: CoinGrantTarget;
  creditedCount: number;
  totalAmount: number;
  credited: { studentId: string; ledgerEntryId: string; totalBalance: number }[];
  skippedCount: number;
  skipped: { studentId: string; reason: string }[];
  createdDatetime: string;
}

/** i18n key of each reason a student was left out; an unknown one reads as generic. */
export function skipReasonKey(reason: string): string {
  return reason === 'ACCOUNT_INACTIVE' || reason === 'ACCOUNT_NOT_FOUND'
    ? `accounting.coinAdjustment.skipped.reason.${reason}`
    : 'accounting.coinAdjustment.skipped.reason.unknown';
}

/**
 * Same request: retrying it must reuse its grant id, so Accounting never credits it twice. Any
 * change of students, amount or reason is another request.
 */
export function draftFingerprint(courseId: string, draft: CoinAdjustmentDraft): string {
  return JSON.stringify([
    courseId,
    draft.mode,
    draft.recipients.target,
    [...(draft.recipients.studentIds ?? [])].sort(),
    draft.amount,
    draft.reason,
  ]);
}

/** Fields of the panel a validation error can point at. */
export type CoinGrantField = 'amount' | 'reason' | 'students';

/**
 * A failed grant, reduced to what the panel says. The text comes from
 * `accounting.coinAdjustment.errors.<kind>`; never from the backend.
 */
export type CoinGrantFailure =
  | { kind: 'validation'; fields: readonly CoinGrantField[] }
  | {
      kind:
        | 'archived'
        | 'noEligible'
        | 'overflow'
        | 'idConflict'
        | 'forbidden'
        | 'session'
        | 'disabled'
        | 'retry';
    };

/** Codes proposed by Accounting; the final names land in its error catalog. */
const FAILURE_BY_CODE: Readonly<Record<string, Exclude<CoinGrantFailure['kind'], 'validation'>>> = {
  ACCOUNTING_COIN_GRANT_COHORT_ARCHIVED: 'archived',
  ACCOUNTING_COIN_GRANT_ID_CONFLICT: 'idConflict',
  ACCOUNTING_COIN_GRANT_NO_ELIGIBLE_STUDENTS: 'noEligible',
  ACCOUNTING_COIN_GRANT_BALANCE_OVERFLOW: 'overflow',
};

const FIELD_BY_WIRE: Readonly<Record<string, CoinGrantField>> = {
  amount: 'amount',
  reason: 'reason',
  student_ids: 'students',
  studentIds: 'students',
  target: 'students',
};

/** Reads a failed grant by its `code`, then by its status; never by its message. */
export function toCoinGrantFailure(error: unknown): CoinGrantFailure {
  const code = error instanceof ApiError ? error.code : null;
  const known = code ? FAILURE_BY_CODE[code] : undefined;
  if (known) return { kind: known };
  const status = httpStatusOf(error);
  if (status === 400 || code === 'VALIDATION_ERROR') {
    const wire = error instanceof ApiError ? error.errors : [];
    const fields = new Set<CoinGrantField>();
    for (const item of wire) {
      const field = FIELD_BY_WIRE[item.field];
      if (field) fields.add(field);
    }
    return { kind: 'validation', fields: [...fields] };
  }
  if (status === 401) return { kind: 'session' };
  if (status === 403) return { kind: 'forbidden' };
  if (status === 404) return { kind: 'disabled' };
  return { kind: 'retry' };
}

/** A failure after which the same grant id must be sent again. */
export function keepsGrantId(failure: CoinGrantFailure): boolean {
  return failure.kind !== 'idConflict';
}
