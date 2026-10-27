import { isSystemActor } from '../../../data-access/system-actor';

type BadgeTone = 'primary' | 'secondary' | 'gold' | 'success' | 'danger' | 'neutral';

/** i18n prefix of every label of the audit screen. */
const AUDIT_KEYS = 'admin.backoffice.audit';

/** i18n key and badge tone of the event types the backoffice audits. */
const EVENT_TYPES: Record<string, { labelKey: string; tone: BadgeTone }> = {
  PARAMETER_CHANGED: { labelKey: `${AUDIT_KEYS}.events.parameterChanged`, tone: 'gold' },
  PARAMETER_CONFIRMED: { labelKey: `${AUDIT_KEYS}.events.parameterConfirmed`, tone: 'success' },
  PARAMETER_DEFINITION_CREATED: {
    labelKey: `${AUDIT_KEYS}.events.parameterDefinitionCreated`,
    tone: 'success',
  },
  // Named so it never shows as a raw code; not offered in the filter groups (S3-16) yet.
  SYSTEM_SETTING_CHANGED: {
    labelKey: `${AUDIT_KEYS}.events.systemSettingChanged`,
    tone: 'gold',
  },
  ADMIN_ASSIGNED: { labelKey: `${AUDIT_KEYS}.events.adminAssigned`, tone: 'success' },
  ADMIN_REVOKED: { labelKey: `${AUDIT_KEYS}.events.adminRevoked`, tone: 'danger' },
  ACCESS_APPROVED: { labelKey: `${AUDIT_KEYS}.events.accessApproved`, tone: 'success' },
  ACCESS_REJECTED: { labelKey: `${AUDIT_KEYS}.events.accessRejected`, tone: 'danger' },
  EMAIL_ENABLED: { labelKey: `${AUDIT_KEYS}.events.emailEnabled`, tone: 'secondary' },
  EMAIL_REMOVED: { labelKey: `${AUDIT_KEYS}.events.emailRemoved`, tone: 'danger' },
  CREDENTIAL_CREATED: { labelKey: `${AUDIT_KEYS}.events.credentialCreated`, tone: 'secondary' },
  CREDENTIAL_ENABLED: { labelKey: `${AUDIT_KEYS}.events.credentialEnabled`, tone: 'success' },
  CREDENTIAL_DISABLED: { labelKey: `${AUDIT_KEYS}.events.credentialDisabled`, tone: 'danger' },
  MODELS_DISCOVERED: { labelKey: `${AUDIT_KEYS}.events.modelsDiscovered`, tone: 'neutral' },
  DLT_REPLAYED: { labelKey: `${AUDIT_KEYS}.events.dltReplayed`, tone: 'neutral' },
};

/**
 * i18n key of the readable name of an event type, or null when the type has no name yet.
 * An unnamed type is shown as the backend sent it, so two different events never look alike
 * on a screen whose job is to trace them.
 */
export function eventLabelKey(type: string): string | null {
  return Object.hasOwn(EVENT_TYPES, type) ? EVENT_TYPES[type].labelKey : null;
}

export function eventTone(type: string): BadgeTone {
  return Object.hasOwn(EVENT_TYPES, type) ? EVENT_TYPES[type].tone : 'neutral';
}

/** Grouped event categories for structured multi-selection. */
export interface EventCategoryGroup {
  /** Identifier of the group / entity. */
  groupKey: string;
  /** i18n key of the group title. */
  nameKey: string;
  events: { value: string; labelKey: string }[];
}

/**
 * Event types of each group of the filter, in the order they are offered. Only the types
 * `GET /backoffice/audit` answers: any other type alone returns an empty page
 * (`AuditHistoryFilter.canMatch`), which would read as "nothing happened" when the event is simply
 * not recorded. A name in {@link EVENT_TYPES} is not a reason to offer it: add a type here only
 * once the backend serves it.
 */
const EVENT_GROUPS: { group: string; types: string[] }[] = [
  { group: 'parameters', types: ['PARAMETER_CHANGED', 'PARAMETER_DEFINITION_CREATED'] },
];

export const GROUPED_EVENT_CATEGORIES: EventCategoryGroup[] = EVENT_GROUPS.map(
  ({ group, types }) => ({
    groupKey: group,
    nameKey: `${AUDIT_KEYS}.eventGroups.${group}`,
    events: types.map(value => ({ value, labelKey: EVENT_TYPES[value].labelKey })),
  }),
);

/**
 * i18n key of a service-to-service call (`MS`, the Gateway's service role). A person's role is
 * named by `RoleLabelPipe`, which also returns any other value unchanged.
 */
export function serviceRoleLabelKey(role: string | null | undefined): string | null {
  return role?.trim() === 'MS' ? `${AUDIT_KEYS}.roles.service` : null;
}

/** Service names the audit reports as its source, by i18n key. */
const SOURCE_KEYS: Record<string, string> = {
  'backoffice-service': `${AUDIT_KEYS}.sources.backoffice`,
  'tema-12-backoffice-service': `${AUDIT_KEYS}.sources.backoffice`,
  'users-service': `${AUDIT_KEYS}.sources.users`,
};

/** i18n key of the service that reported the entry, or null when it has no name yet. */
export function auditSourceLabelKey(source: string | null | undefined): string | null {
  const value = source?.trim() ?? '';
  return Object.hasOwn(SOURCE_KEYS, value) ? SOURCE_KEYS[value] : null;
}

/** i18n key for an actor written by the platform itself (`SYSTEM*`); null for an account. */
export function auditActorLabelKey(actorId: string | null | undefined): string | null {
  return isSystemActor(actorId) ? `${AUDIT_KEYS}.actor.system` : null;
}
