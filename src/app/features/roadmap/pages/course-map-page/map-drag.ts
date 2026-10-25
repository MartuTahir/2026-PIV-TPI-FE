/**
 * Decisions of the drag and drop of the teacher's map, kept pure so they can be tested without a
 * browser: where a node was dropped, whether that swaps it with a sibling or moves it to another
 * unit. A swap exchanges display order only: rules never travel with it (R05).
 */

import { NODE_SLOT_HEIGHT, NODE_SLOT_WIDTH, type Point } from './map-layout';

/** Node the teacher is dragging. */
export interface DropNode {
  id: string;
  sectionId: string;
  x: number;
  y: number;
}

/** Circle of a unit as the map draws it. */
export interface DropUnit {
  id: string;
  cx: number;
  cy: number;
  radius: number;
}

/** What dropping a node on a point does. */
export type DropPlan =
  /** Dropped on a sibling of its own unit: swap places and rules. */
  | { kind: 'swap'; sectionId: string; targetNodeId: string }
  /** Dropped inside another unit: move the node there. */
  | { kind: 'move'; sectionId: string; targetSectionId: string }
  /** Dropped inside its own unit but not on a node: nothing changes. */
  | { kind: 'none' }
  /** Dropped outside every unit: refused, the node goes back to where it was. */
  | { kind: 'reject' };

/**
 * Unit under a point, or null when the point is outside every unit. When two circles overlap (a
 * unit that grew around a node the teacher placed far away), the one whose border is closest wins.
 */
export function unitAtPoint(units: readonly DropUnit[], point: Point): DropUnit | null {
  let found: DropUnit | null = null;
  let best = Infinity;
  for (const unit of units) {
    const distance = Math.hypot(point.x - unit.cx, point.y - unit.cy);
    if (distance > unit.radius) continue;
    const ratio = distance / Math.max(unit.radius, 1);
    if (ratio < best) {
      best = ratio;
      found = unit;
    }
  }
  return found;
}

/**
 * Node slot under a point, ignoring the node being dragged: the closest one whose slot contains
 * the point. Null when the point falls on empty space.
 */
export function nodeAtPoint(
  nodes: readonly DropNode[],
  point: Point,
  ignoreId: string,
): DropNode | null {
  let found: DropNode | null = null;
  let best = Infinity;
  for (const node of nodes) {
    if (node.id === ignoreId) continue;
    const dx = Math.abs(point.x - node.x);
    const dy = Math.abs(point.y - node.y);
    if (dx > NODE_SLOT_WIDTH / 2 || dy > NODE_SLOT_HEIGHT / 2) continue;
    const distance = Math.hypot(dx, dy);
    if (distance < best) {
      best = distance;
      found = node;
    }
  }
  return found;
}

/**
 * What the drop of `dragged` on `point` does. A node only ever stays inside a unit: outside all of
 * them the drop is refused instead of leaving the node hanging on the canvas.
 *
 * @param dragged node being dragged, with the unit it belongs to.
 * @param point place where it was dropped, in canvas coordinates.
 * @param siblings nodes of every unit, with their drawn position.
 * @param units unit circles as drawn.
 */
export function planNodeDrop(
  dragged: DropNode,
  point: Point,
  siblings: readonly DropNode[],
  units: readonly DropUnit[],
): DropPlan {
  const unit = unitAtPoint(units, point);
  if (!unit) return { kind: 'reject' };
  if (unit.id !== dragged.sectionId) {
    return { kind: 'move', sectionId: dragged.sectionId, targetSectionId: unit.id };
  }
  const target = nodeAtPoint(
    siblings.filter(node => node.sectionId === dragged.sectionId),
    point,
    dragged.id,
  );
  return target
    ? { kind: 'swap', sectionId: dragged.sectionId, targetNodeId: target.id }
    : { kind: 'none' };
}
