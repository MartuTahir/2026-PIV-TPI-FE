import { errorCode, errorStatus } from '../../../core/http/user-error-message';
import type {
  CreditActivationDiagnosis,
  CreditEconomyMode,
  StudentCreditPosition,
  StudentCreditPurchase,
  StudentCreditSourceBalance,
} from './credit-economy-v2.models';

/** An exact credit decimal as the service sends it; anything else is not shown as a number. */
const CREDIT_DECIMAL = /^-?\d+(\.\d+)?$/;

/** The mode, only when the service names a known one; an unknown or missing value enables nothing. */
export function creditEconomyMode(value: string | null | undefined): CreditEconomyMode | null {
  return value === 'TRACKING' || value === 'MANAGED' ? value : null;
}

/**
 * Which balance a student screen shows.
 *
 * - `V1`: the cohort is TRACKING, so the V1 screens keep their meaning.
 * - `MANAGED`: spendable (`usable`) and accounting (`available`) are shown apart. A missing or
 *   unreadable spendable is `null` and must read as "not available", never as zero.
 * - `UNKNOWN`: no position, or a mode this client does not know: keep V1 and show no V2 balance.
 */
export type StudentCreditView =
  | { readonly view: 'V1' }
  | { readonly view: 'UNKNOWN' }
  | {
      readonly view: 'MANAGED';
      readonly accounting: string;
      readonly spendable: string | null;
      readonly assigned: string;
      readonly consumed: string;
      readonly reserved: string;
      /** Restricted rights outside reservations: shown next to `reserved`, never added to it. */
      readonly frozenUnreserved: string;
      readonly restrictionReason: string | null;
    };

export function studentCreditView(
  position: StudentCreditPosition | undefined | null,
): StudentCreditView {
  if (!position) return { view: 'UNKNOWN' };
  switch (creditEconomyMode(position.mode)) {
    case 'TRACKING':
      return { view: 'V1' };
    case 'MANAGED': {
      const { balance, restrictions } = position;
      return {
        view: 'MANAGED',
        accounting: balance.available,
        spendable: isCreditDecimal(balance.usable) ? balance.usable : null,
        assigned: balance.assigned,
        consumed: balance.consumed,
        reserved: balance.reserved,
        frozenUnreserved: restrictions.frozenUnreserved,
        restrictionReason: restrictions.reason,
      };
    }
    default:
      return { view: 'UNKNOWN' };
  }
}

/** Whether a value is an exact credit decimal; reads the text, never calculates. */
export function isCreditDecimal(value: unknown): value is string {
  return typeof value === 'string' && CREDIT_DECIMAL.test(value);
}

/** Rows of the student's rights that share a funding origin and an acquisition. */
export interface CreditProvenanceGroup {
  readonly fundingKey: string;
  readonly acquisitionKey: string;
  /** Each row keeps its own backing and amounts; the client never sums them. */
  readonly rows: readonly CreditProvenanceRow[];
}

export interface CreditProvenanceRow {
  readonly backingKey: string;
  readonly restricted: boolean;
  readonly reasonKey: string | null;
  readonly restrictedAt: string | null;
  readonly assigned: string;
  readonly consumed: string;
  readonly reserved: string;
  readonly usable: string;
  readonly frozenUnreserved: string;
}

const FUNDING_KINDS = ['ADMIN', 'TEACHER', 'LEGACY_UNKNOWN'] as const;
const ACQUISITIONS = ['FREE', 'DIRECT_PURCHASE', 'AUCTION', 'LEGACY_UNKNOWN'] as const;
const BACKING_STATES = ['ACTIVE', 'FROZEN', 'REVIEW_REQUIRED', 'RETIRED'] as const;
const RESTRICTION_REASONS = ['BACKING_INVALID', 'CREDENTIAL_CHANGED', 'ECONOMIC_REVIEW'] as const;
const APPROVAL_STATES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as const;

/** Translation key of an open wire value; an unknown one gets a safe generic label. */
export function creditEconomyLabelKey(
  group: 'funding' | 'acquisition' | 'backing' | 'reason' | 'approval',
  value: string | null | undefined,
): string {
  const known: Record<typeof group, readonly string[]> = {
    funding: FUNDING_KINDS,
    acquisition: ACQUISITIONS,
    backing: BACKING_STATES,
    reason: RESTRICTION_REASONS,
    approval: APPROVAL_STATES,
  };
  const key = value && known[group].includes(value) ? value : 'unknown';
  return `aiCredits.economy.${group}.${key}`;
}

/** Groups the breakdown by funding and acquisition, in the service order, without summing. */
export function creditProvenanceGroups(
  breakdown: readonly StudentCreditSourceBalance[] | undefined,
): CreditProvenanceGroup[] {
  const groups = new Map<
    string,
    { fundingKey: string; acquisitionKey: string; rows: CreditProvenanceRow[] }
  >();
  for (const row of breakdown ?? []) {
    const fundingKey = creditEconomyLabelKey('funding', row.funding);
    const acquisitionKey = creditEconomyLabelKey('acquisition', row.acquisition);
    const id = fundingKey + '|' + acquisitionKey;
    const group = groups.get(id) ?? { fundingKey, acquisitionKey, rows: [] };
    groups.set(id, group);
    group.rows.push({
      backingKey: creditEconomyLabelKey('backing', row.backing),
      restricted: row.backing !== 'ACTIVE',
      reasonKey: row.reason ? creditEconomyLabelKey('reason', row.reason) : null,
      restrictedAt: row.restrictedAt,
      assigned: row.assigned,
      consumed: row.consumed,
      reserved: row.reserved,
      usable: row.usable,
      frozenUnreserved: row.frozenUnreserved,
    });
  }
  return [...groups.values()];
}

/** Public state of a delivered purchase. Refund eligibility is Market's, never decided here. */
export type CreditPurchaseState = 'DELIVERED' | 'WITHDRAWN' | 'CLOSED' | 'UNKNOWN';

export function creditPurchaseState(purchase: StudentCreditPurchase): CreditPurchaseState {
  switch (purchase.disposition) {
    case null:
    case undefined:
      return 'DELIVERED';
    case 'WITHDRAWN_AFTER_DELIVERY':
      return 'WITHDRAWN';
    case 'CLOSED_UNDELIVERED':
      return 'CLOSED';
    default:
      return 'UNKNOWN';
  }
}

/** MANAGED can be activated only from TRACKING with every precondition the service checked. */
export function activationReady(diagnosis: CreditActivationDiagnosis | undefined | null): boolean {
  return (
    !!diagnosis &&
    diagnosis.mode === 'TRACKING' &&
    diagnosis.reconciled &&
    diagnosis.backed &&
    diagnosis.drained &&
    diagnosis.configured
  );
}

/**
 * What a screen does after a failed V2 command.
 *
 * - `validation` (400/422): mark the fields; the submission is not applied.
 * - `forbidden` (401/403): restrict the screen and clear its context.
 * - `unavailable` (404): the feature, cohort or resource is not available (or a foreign key).
 * - `credential`, `limitsRequired`, `limitExhausted` (409 with a reason): explain and let fix it.
 * - `conflict` (other 409): re-read the version or diagnosis before trying again.
 * - `rateLimited` (429): nothing was applied; wait and send it again.
 * - `unknownOutcome` (408, 5xx, network, timeout): query the state and retry with the same key
 *   and body.
 */
export type CreditCommandFailure =
  | 'validation'
  | 'forbidden'
  | 'unavailable'
  | 'credential'
  | 'limitsRequired'
  | 'limitExhausted'
  | 'conflict'
  | 'rateLimited'
  | 'unknownOutcome';

export function creditCommandFailure(error: unknown): CreditCommandFailure {
  const status = errorStatus(error);
  if (status === 400 || status === 422) return 'validation';
  if (status === 401 || status === 403) return 'forbidden';
  if (status === 404) return 'unavailable';
  if (status === 409) {
    switch (errorCode(error)) {
      case 'credit_funding_credential_unavailable':
        return 'credential';
      case 'credit_funding_limits_required':
        return 'limitsRequired';
      case 'credit_funding_limit_exhausted':
        return 'limitExhausted';
      default:
        return 'conflict';
    }
  }
  if (status === 429) return 'rateLimited';
  // A request timeout says nothing about whether the command was applied.
  if (status === 408) return 'unknownOutcome';
  if (status > 400 && status < 500) return 'validation';
  return 'unknownOutcome';
}

/**
 * Whether a failed V2 read means there is no economy to show here, so the screen hides it instead
 * of reporting an error: 404 before the first checkpoint, 501 where llm-service has V2 off, and
 * 401/403 for a person who cannot read it. Asking again would not change any of them.
 */
export function creditEconomyAbsent(error: unknown): boolean {
  return [401, 403, 404, 501].includes(errorStatus(error));
}
