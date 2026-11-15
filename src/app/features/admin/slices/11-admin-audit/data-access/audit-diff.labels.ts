import { I18nPort } from '../../../../../core/i18n';
import {
  OWNER_MICROSERVICE_KEYS,
  PARAMETER_TYPE_KEYS,
  VALUE_TYPE_KEYS,
  LocalizedOption,
} from '../../01-parameters-catalog/data-access/parameter-definition-creation.models';
import { AuditEntry } from './admin-audit.models';
import { isPlainObject, valueText } from './audit-diff.view';

/** i18n prefix of the comparison texts. */
const DIFF_KEYS = 'admin.backoffice.audit.diff';

/** Separator between the rules of a validation rule set, e.g. "Largo máximo: 20 · Largo mínimo: 5". */
const RULES_SEPARATOR = ' · ';

/** Fields whose value is one of a closed set of codes, with the options that name each code. */
const CODE_FIELDS: ReadonlyMap<string, readonly LocalizedOption[]> = new Map([
  ['ownerMicroservice', OWNER_MICROSERVICE_KEYS],
  ['parameterType', PARAMETER_TYPE_KEYS],
  ['valueType', VALUE_TYPE_KEYS],
]);

/** Status codes of a parameter definition and the key that names each one. */
const STATUS_KEYS: ReadonlyMap<string, string> = new Map([
  ['ACTIVE', 'active'],
  ['INACTIVE', 'inactive'],
  ['DEPRECATED', 'deprecated'],
]);

/** Reasons the backend writes itself, in English or as codes, and the key that translates each one. */
const REASON_KEYS: ReadonlyMap<string, string> = new Map([
  ['Initial dynamic parameter definition creation', 'initialDefinition'],
  ['OVERRIDE_REMOVED', 'overrideRemoved'],
  ['ORGANIZATION_PARAMETER_DELETED', 'organizationParameterDeleted'],
  ['Initial organization email domain rules', 'initialOrganizationDomains'],
  ['Changed from system setting SYS-06', 'changedFromSys06'],
]);

/** `param_key` and `paramKey` are the same field: the audit trail may carry either spelling. */
function camelCase(name: string): string {
  return name.replace(/_([a-zA-Z0-9])/g, (_match, letter: string) => letter.toUpperCase());
}

/**
 * Name of a stored field as the ADMIN reads it (`param_key` → "Clave"). A field the dictionary
 * does not know keeps its stored name, so no data of another kind of event is ever hidden.
 */
export function auditFieldLabel(i18n: I18nPort, field: string): string {
  const key = `${DIFF_KEYS}.fields.${camelCase(field)}`;
  return i18n.has(key) ? i18n.t(key) : field;
}

/**
 * A stored value as the ADMIN reads it: a known code by its name (`T01_USERS` → "Usuarios y
 * Autenticación"), a validation rule set as a sentence, anything else as `text`, the plain form
 * the comparison already had.
 *
 * @param field stored name of the field the value belongs to; null for a plain value.
 * @param value the stored value.
 * @param text the plain text of the value, returned when nothing names it better.
 */
export function auditValueLabel(
  i18n: I18nPort,
  field: string | null,
  value: unknown,
  text: string,
): string {
  if (field === null) return text;
  const name = camelCase(field);
  if (name === 'validationRules' && isPlainObject(value)) {
    return rulesText(i18n, value) ?? text;
  }
  if (typeof value !== 'string') return text;
  const option = CODE_FIELDS.get(name)?.find(candidate => candidate.value === value);
  if (option && i18n.has(option.labelKey)) return i18n.t(option.labelKey);
  const statusKey = STATUS_KEYS.get(value);
  if (name === 'status' && statusKey !== undefined) {
    return i18n.t(`${DIFF_KEYS}.statuses.${statusKey}`);
  }
  return text;
}

/** The raw reason text from the entry, falling back to `payload.reason` only when `entry.reason` is absent. */
export function rawReasonOf(
  entry: Pick<AuditEntry, 'reason' | 'payload'> | null | undefined,
): string | null {
  if (!entry) {
    return null;
  }
  const reason = entry.reason ?? entry.payload?.['reason'];
  if (typeof reason !== 'string') {
    return null;
  }
  const trimmed = reason.trim();
  return trimmed === '' ? null : trimmed;
}

/** The reason of a change, translated when it is one the backend writes itself. */
export function auditReasonLabel(i18n: I18nPort, reason: string): string {
  const key = REASON_KEYS.get(reason);
  return key === undefined ? reason : i18n.t(`${DIFF_KEYS}.reasons.${key}`);
}

/** Validation rules as one sentence; null for an empty set, which reads better as `{}`. */
function rulesText(i18n: I18nPort, rules: Record<string, unknown>): string | null {
  const entries = Object.entries(rules);
  if (entries.length === 0) return null;
  return entries
    .map(([rule, limit]) => {
      const key = `${DIFF_KEYS}.rules.${camelCase(rule)}`;
      const name = i18n.has(key) ? i18n.t(key) : rule;
      const shown = Array.isArray(limit) ? limit.map(valueText).join(', ') : valueText(limit);
      return `${name}: ${shown}`;
    })
    .join(RULES_SEPARATOR);
}
