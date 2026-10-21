/**
 * How the governance screen names what llm-service records with codes: the audit actions, the
 * roles that did them and the verification intervals. A person never reads a backend code.
 */

/**
 * Actions llm-service writes to the calibration audit trail (`resource_type = CALIBRATION`), in
 * the order the filter offers them. Each has its text under `audit.actions.<code>`.
 */
export const AUDIT_ACTIONS = [
  'DRAFT_CREATED',
  'DRAFT_UPDATED',
  'DRAFT_SKILL_UPLOADED',
  'DRAFT_CONSUMED',
  'DRAFT_ABANDONED',
  'DRAFT_READ',
  'DRAFT_RESOURCES_READ',
  'ADMIN_DRAFT_READ',
  'LIMIT_POLICY_VERSION_CREATED',
  'EVALUATOR_PROMOTED',
  'EVALUATOR_PROMOTION_FAILED',
] as const;

/** Roles llm-service records as the author of an audit event. */
const ACTOR_ROLES = ['TEACHER', 'ADMIN', 'SYSTEM'] as const;

/** Codes llm-service stores as the reason of an event it wrote itself, not one a person typed. */
const REASON_CODES = ['RUN_QUEUED'] as const;

const PREFIX = 'admin.calibrationGovernance';

/** @param action the code llm-service recorded @returns the i18n key of what happened */
export function auditActionKey(action: string): string {
  return (AUDIT_ACTIONS as readonly string[]).includes(action)
    ? `${PREFIX}.audit.actions.${action}`
    : `${PREFIX}.audit.actions.other`;
}

/** @param role the recorded role, if any @returns the i18n key of who did it, or null */
export function actorRoleKey(role: string | null | undefined): string | null {
  return role && (ACTOR_ROLES as readonly string[]).includes(role)
    ? `${PREFIX}.audit.roles.${role}`
    : null;
}

/**
 * The reason column holds what a person typed (an admin query, a discarded draft) or a code that
 * llm-service wrote. Typed text is shown as it is; a known code gets its text; any other code is
 * hidden, because it means nothing to a person.
 *
 * @param reason the recorded reason, if any
 * @returns the text to show, or the i18n key of a known code (`key`), or nothing
 */
export function auditReason(
  reason: string | null | undefined,
): { text: string } | { key: string } | null {
  const value = reason?.trim() ?? '';
  if (value === '') {
    return null;
  }
  if (!/^[A-Z0-9_]+$/.test(value)) {
    return { text: value };
  }
  return (REASON_CODES as readonly string[]).includes(value)
    ? { key: `${PREFIX}.audit.reasons.${value}` }
    : null;
}

/** Verification intervals the admin picks from, in seconds: from every hour to every month. */
export const INTERVAL_PRESETS = [3_600, 21_600, 43_200, 86_400, 259_200, 604_800, 2_592_000];

const DAY = 86_400;
const HOUR = 3_600;
const MINUTE = 60;

/**
 * @param seconds a verification interval
 * @returns the i18n key and count that say it in words ("every 3 days")
 */
export function intervalText(seconds: number): { key: string; count: number } {
  const unit =
    seconds % DAY === 0
      ? { name: 'days', size: DAY }
      : seconds % HOUR === 0
        ? { name: 'hours', size: HOUR }
        : seconds % MINUTE === 0
          ? { name: 'minutes', size: MINUTE }
          : { name: 'seconds', size: 1 };
  const count = seconds / unit.size;
  return {
    key: `${PREFIX}.policy.every.${unit.name}${count === 1 ? 'One' : ''}`,
    count,
  };
}
