import { AuditEntry } from './admin-audit.models';

/** One line of the before/after comparison. */
export interface AuditDiffRow {
  /** Key of the value inside an object (as stored, e.g. `initialLives`); null for a plain value. */
  field: string | null;
  /** Value before the change, as text; null when the entity did not exist yet. */
  before: string | null;
  /** Value after the change, as text; null when the field was removed. */
  after: string | null;
  /** Whether this line changed. */
  changed: boolean;
}

/** Most characters of a value shown in the table summary; the drawer shows it whole. */
const SUMMARY_VALUE_LENGTH = 24;

/** Whether an entry carries a before/after comparison (BE #215); older entries do not. */
export function hasChange(entry: AuditEntry): boolean {
  return isPresent(entry.newValue) || isPresent(entry.oldValue);
}

/** Whether an entry records the creation of its entity: it has an after and no before. */
export function isCreation(entry: AuditEntry): boolean {
  return !isPresent(entry.oldValue) && isPresent(entry.newValue);
}

/**
 * Lines of the before/after comparison of an entry.
 *
 * Two objects (e.g. PAR-12 `{initialLives, maxLives}`) are compared key by key: the keys of the
 * new value first, in their order, then the keys only the old one had. Anything else (numbers,
 * texts, lists, or an object against a plain value) is one line with the whole value, and so are
 * two objects without a single key between them, so the comparison is never left empty.
 *
 * A creation (no before) marks no line as changed: there was no earlier value to change, so
 * every field of a new definition is a value it starts with, not a change.
 */
export function diffRows(oldValue: unknown, newValue: unknown): AuditDiffRow[] {
  const before = isPresent(oldValue) ? oldValue : null;
  const after = isPresent(newValue) ? newValue : null;
  if (isPlainObject(after) && (before === null || isPlainObject(before))) {
    const fields = [...Object.keys(after)];
    for (const key of Object.keys(before ?? {})) {
      if (!fields.includes(key)) fields.push(key);
    }
    if (fields.length === 0) {
      return [wholeValueRow(before, after)];
    }
    return fields.map(field => {
      const previous = before === null ? null : textOf(before, field);
      const next = textOf(after, field);
      return {
        field,
        before: previous,
        after: next,
        changed:
          before !== null &&
          (Object.hasOwn(before, field) !== Object.hasOwn(after, field) || previous !== next),
      };
    });
  }
  return [wholeValueRow(before, after)];
}

/** One line with the whole values, for anything that is not compared key by key. */
function wholeValueRow(before: unknown, after: unknown): AuditDiffRow {
  const previous = before === null ? null : valueText(before);
  const next = after === null ? null : valueText(after);
  return {
    field: null,
    before: previous,
    after: next,
    changed: before !== null && previous !== next,
  };
}

/**
 * Short form of a change for the table row: `3 → 5` for a plain value, the new value alone for
 * a creation (`before` null), the old value alone for a removal (`after` null), and null for an
 * object change (the row then offers the full comparison only).
 */
export function changeSummary(
  entry: AuditEntry,
): { before: string | null; after: string | null } | null {
  if (!hasChange(entry) || isPlainObject(entry.newValue) || isPlainObject(entry.oldValue)) {
    return null;
  }
  const before = isPresent(entry.oldValue) ? clip(valueText(entry.oldValue)) : null;
  const after = isPresent(entry.newValue) ? clip(valueText(entry.newValue)) : null;
  return { before, after };
}

/** How many lines of an object change differ, for the summary "Campos que cambiaron: N". */
export function changedFieldCount(entry: AuditEntry): number {
  return diffRows(entry.oldValue, entry.newValue).filter(row => row.changed).length;
}

/** How many fields a created object starts with, for the summary "Nuevo registro: N campos". */
export function createdFieldCount(entry: AuditEntry): number {
  return diffRows(entry.oldValue, entry.newValue).length;
}

/**
 * A stored value as the ADMIN reads it: texts as they are, numbers and booleans as written,
 * and lists or objects as compact JSON (their keys untouched).
 */
export function valueText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value) ?? String(value);
}

function textOf(source: Record<string, unknown>, field: string): string | null {
  return Object.hasOwn(source, field) && isPresent(source[field]) ? valueText(source[field]) : null;
}

function clip(text: string): string {
  return text.length > SUMMARY_VALUE_LENGTH ? `${text.slice(0, SUMMARY_VALUE_LENGTH - 1)}…` : text;
}

function isPresent(value: unknown): boolean {
  return value !== null && value !== undefined;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
