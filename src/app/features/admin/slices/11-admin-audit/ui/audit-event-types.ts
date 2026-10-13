import { isSystemAuthor } from '../../04-parameter-history/data-access/parameter-history.view';

type BadgeTone = 'primary' | 'secondary' | 'gold' | 'success' | 'danger' | 'neutral';

/** i18n prefix of every label of the audit screen. */
const AUDIT_KEYS = 'admin.backoffice.audit';

/** i18n key of an event type nobody has named yet. */
export const OTHER_EVENT_KEY = `${AUDIT_KEYS}.events.other`;

/** i18n key and badge tone of the event types the backoffice audits. */
const EVENT_TYPES: Record<string, { labelKey: string; tone: BadgeTone }> = {
  PARAMETER_CHANGED: { labelKey: `${AUDIT_KEYS}.events.parameterChanged`, tone: 'gold' },
  PARAMETER_CONFIRMED: { labelKey: `${AUDIT_KEYS}.events.parameterConfirmed`, tone: 'success' },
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

/** True when the event type has a name of its own; otherwise the screen shows "Other event". */
export function isKnownEventType(type: string): boolean {
  return Object.hasOwn(EVENT_TYPES, type);
}

/** i18n key of the readable name of an event type; an unknown type gets the "other" key. */
export function eventLabelKey(type: string): string {
  return isKnownEventType(type) ? EVENT_TYPES[type].labelKey : OTHER_EVENT_KEY;
}

export function eventTone(type: string): BadgeTone {
  return isKnownEventType(type) ? EVENT_TYPES[type].tone : 'neutral';
}

/** Grouped event categories for structured multi-selection. */
export interface EventCategoryGroup {
  /** i18n key of the group title. */
  nameKey: string;
  events: { value: string; labelKey: string }[];
}

/** Event types of each group of the filter, in the order they are offered. */
const EVENT_GROUPS: { group: string; types: string[] }[] = [
  { group: 'parameters', types: ['PARAMETER_CHANGED', 'PARAMETER_CONFIRMED'] },
  {
    group: 'security',
    types: [
      'ADMIN_ASSIGNED',
      'ADMIN_REVOKED',
      'ACCESS_APPROVED',
      'ACCESS_REJECTED',
      'EMAIL_ENABLED',
      'EMAIL_REMOVED',
    ],
  },
  {
    group: 'credentials',
    types: ['CREDENTIAL_CREATED', 'CREDENTIAL_ENABLED', 'CREDENTIAL_DISABLED'],
  },
  { group: 'system', types: ['MODELS_DISCOVERED', 'DLT_REPLAYED'] },
];

export const GROUPED_EVENT_CATEGORIES: EventCategoryGroup[] = EVENT_GROUPS.map(
  ({ group, types }) => ({
    nameKey: `${AUDIT_KEYS}.eventGroups.${group}`,
    events: types.map(value => ({ value, labelKey: eventLabelKey(value) })),
  }),
);

/** Platform roles that already have a translated name (the same labels as `RoleLabelPipe`). */
const PERSON_ROLES = new Set(['ADMIN', 'GESTOR', 'PROFESSOR', 'STUDENT']);

/** Service names the audit reports as its source, by i18n key. */
const SOURCE_KEYS: Record<string, string> = {
  'backoffice-service': `${AUDIT_KEYS}.sources.backoffice`,
  'tema-12-backoffice-service': `${AUDIT_KEYS}.sources.backoffice`,
  'users-service': `${AUDIT_KEYS}.sources.users`,
};

/**
 * i18n key of the actor's role: a person's role reuses `navbar.roles`, a service call (`MS`)
 * is "Service", and any other value is "Other role". Null when the entry has no role.
 */
export function auditRoleLabelKey(role: string | null | undefined): string | null {
  const value = role?.trim();
  if (!value) {
    return null;
  }
  if (PERSON_ROLES.has(value)) {
    return `navbar.roles.${value}`;
  }
  return value === 'MS' ? `${AUDIT_KEYS}.roles.service` : `${AUDIT_KEYS}.roles.other`;
}

/** i18n key of the service that reported the entry; null when the entry has no source. */
export function auditSourceLabelKey(source: string | null | undefined): string | null {
  const value = source?.trim();
  if (!value) {
    return null;
  }
  return Object.hasOwn(SOURCE_KEYS, value) ? SOURCE_KEYS[value] : `${AUDIT_KEYS}.sources.other`;
}

/** i18n key for an actor written by the platform itself (`SYSTEM*`); null for a real account. */
export function auditActorLabelKey(actorId: string | null | undefined): string | null {
  return actorId?.trim() && isSystemAuthor(actorId) ? `${AUDIT_KEYS}.actor.system` : null;
}
