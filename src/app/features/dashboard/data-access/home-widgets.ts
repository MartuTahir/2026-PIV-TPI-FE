import type { GenericBackpackItem, GenericWidgetSize } from '@2026-p4-fe/ui';

/**
 * Widgets the student can put on the home. Pending challenges and the calendar of the kit are
 * left out: no service outside the roadmap lists open challenges with their closing dates yet.
 */
export const HOME_WIDGET_KINDS = ['grades', 'attendance', 'surveys', 'backpack'] as const;

export type HomeWidgetKind = (typeof HOME_WIDGET_KINDS)[number];

/** One widget placed on the home, in the order the student added it. */
export interface HomeWidget {
  readonly id: HomeWidgetKind;
  readonly size: GenericWidgetSize;
}

const SIZES: readonly GenericWidgetSize[] = ['mini', 'medium', 'large'];

function isKind(value: unknown): value is HomeWidgetKind {
  return HOME_WIDGET_KINDS.includes(value as HomeWidgetKind);
}

function isSize(value: unknown): value is GenericWidgetSize {
  return SIZES.includes(value as GenericWidgetSize);
}

/** Reads the saved layout; anything broken or unknown is dropped, never thrown. */
export function parseWidgetLayout(raw: string | null): HomeWidget[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const layout: HomeWidget[] = [];
  for (const entry of parsed as unknown[]) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { id, size } = entry as Record<string, unknown>;
    if (isKind(id) && isSize(size) && !layout.some(widget => widget.id === id)) {
      layout.push({ id, size });
    }
  }
  return layout;
}

/** Size a widget takes when the student asks to change it: the next one, wrapping around. */
export function nextWidgetSize(size: GenericWidgetSize): GenericWidgetSize {
  return SIZES[(SIZES.indexOf(size) + 1) % SIZES.length];
}

/** Attendance 0–100 of a course, or `null` while no class was given. */
export function attendancePercent(history: {
  readonly attendancePercent?: number | null;
  readonly classesGiven: number;
  readonly absences: number;
}): number | null {
  if (history.attendancePercent !== undefined && history.attendancePercent !== null) {
    return Math.round(history.attendancePercent);
  }
  if (history.classesGiven <= 0) return null;
  return Math.round(((history.classesGiven - history.absences) / history.classesGiven) * 100);
}

/** Owned items of a course grouped by catalog item; consumed units are no longer owned. */
export function groupBackpack(
  items: readonly {
    readonly itemName: string;
    readonly catalogItemId?: string;
    readonly status: string;
  }[],
): GenericBackpackItem[] {
  const grouped = new Map<string, { id: string; label: string; quantity: number }>();
  for (const item of items) {
    if (item.status === 'CONSUMED') continue;
    const id = item.catalogItemId ?? item.itemName;
    const entry = grouped.get(id);
    if (entry) entry.quantity++;
    else grouped.set(id, { id, label: item.itemName, quantity: 1 });
  }
  return [...grouped.values()];
}
