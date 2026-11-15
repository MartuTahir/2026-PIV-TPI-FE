import { isSystemActor } from '../../../data-access/system-actor';

type BadgeTone = 'primary' | 'secondary' | 'gold' | 'success' | 'danger' | 'neutral';

/** i18n prefix of every label of the audit screen. */
const AUDIT_KEYS = 'admin.backoffice.audit';

/** i18n key and badge tone of the event types the backoffice audits. */
const EVENT_TYPES: Record<string, { labelKey: string; tone: BadgeTone; group: string }> = {
  PARAMETER_CHANGED: {
    labelKey: AUDIT_KEYS + '.events.parameterChanged',
    tone: 'gold',
    group: 'parameters',
  },
  PARAMETER_DEFINITION_CREATED: {
    labelKey: AUDIT_KEYS + '.events.parameterDefinitionCreated',
    tone: 'success',
    group: 'parameters',
  },
  PARAMETER_DELETED: {
    labelKey: AUDIT_KEYS + '.events.parameterDeleted',
    tone: 'danger',
    group: 'parameters',
  },
  SYSTEM_SETTING_CHANGED: {
    labelKey: AUDIT_KEYS + '.events.systemSettingChanged',
    tone: 'gold',
    group: 'system',
  },
};

/** Resource types served by the backoffice; adding a type requires only one entry and translations. */
export const ENTITY_TYPES: { value: string; labelKey: string; group: string }[] = [
  {
    value: 'GLOBAL_PARAMETER',
    labelKey: AUDIT_KEYS + '.entityTypes.globalParameter',
    group: 'parameters',
  },
  {
    value: 'PARAMETER_DEFINITION',
    labelKey: AUDIT_KEYS + '.entityTypes.parameterDefinition',
    group: 'parameters',
  },
  { value: 'SYSTEM_SETTING', labelKey: AUDIT_KEYS + '.entityTypes.systemSetting', group: 'system' },
];

/** Returns the resource types allowed when the given topic/entity group is active. */
export function entityTypesForGroup(
  group: string | null | undefined,
): { value: string; labelKey: string; group: string }[] {
  if (!group || group === 'all') {
    return ENTITY_TYPES;
  }
  return ENTITY_TYPES.filter(option => option.group === group);
}

/** Serializes selected entity types in canonical `ENTITY_TYPES` order to avoid redundant queries. */
export function canonicalEntityTypes(selected: readonly string[]): string[] {
  return ENTITY_TYPES.map(option => option.value).filter(value => selected.includes(value));
}

/** i18n key of a resource type, or null so unknown types can render their raw code. */
export function entityTypeLabelKey(type: string): string | null {
  return ENTITY_TYPES.find(option => option.value === type)?.labelKey ?? null;
}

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

/** Grouped options derive from the label table so later phases append entries only. */
export const GROUPED_EVENT_CATEGORIES: EventCategoryGroup[] = Array.from(
  new Set(Object.values(EVENT_TYPES).map(event => event.group)),
  group => ({
    groupKey: group,
    nameKey: AUDIT_KEYS + '.eventGroups.' + group,
    events: Object.entries(EVENT_TYPES)
      .filter(([, event]) => event.group === group)
      .map(([value, event]) => ({ value, labelKey: event.labelKey })),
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

/** i18n key for platform/service actors (`SYSTEM*` or `actorKind === 'SERVICE'`); null for an account. */
export function auditActorLabelKey(
  actorId: string | null | undefined,
  actorKind?: string | null,
): string | null {
  if (isSystemActor(actorId)) {
    return `${AUDIT_KEYS}.actor.system`;
  }
  if (actorKind?.trim() === 'SERVICE') {
    return `${AUDIT_KEYS}.actor.service`;
  }
  return null;
}
