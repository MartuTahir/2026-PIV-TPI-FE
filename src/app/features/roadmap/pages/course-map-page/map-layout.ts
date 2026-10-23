/** Card and column sizes of the map's automatic layout, shared by the layout and the boxes. */
export const NODE_WIDTH = 230;
export const NODE_HEIGHT = 74;
export const COLUMN_GAP = 50;
export const ROW_GAP = 24;
export const PADDING_X = 24;
export const PADDING_Y = 20;
export const HEADER_HEIGHT = 44;
export const SECTION_GAP = 80;
export const MIN_SECTION_WIDTH = 260;
/** Top of the first row of units, in canvas coordinates. */
export const CANVAS_TOP = 70;

/** Two nodes of one unit where the first has to be done before the second. */
export interface NodePair {
  from: string;
  to: string;
}

/** The part of a drawn node the unit box needs. */
export interface PlacedNode {
  x: number;
  y: number;
  width?: number;
  height?: number;
}

export interface UnitBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Column of every node of a unit: a node always sits after the ones it requires, so the layout
 * shows the order the student has to follow.
 *
 * Iterates until no column moves, bounded by the number of nodes, so a cycle in the data can never
 * hang the map. Pairs that leave the unit are ignored: they do not order the columns of this one.
 */
export function layoutColumns(
  ids: readonly string[],
  pairs: readonly NodePair[],
): Map<string, number> {
  const columns = new Map<string, number>(ids.map(id => [id, 0]));
  let changed = true;
  let rounds = 0;
  while (changed && rounds < ids.length) {
    changed = false;
    rounds++;
    for (const pair of pairs) {
      if (!columns.has(pair.from) || !columns.has(pair.to)) continue;
      const from = columns.get(pair.from) ?? 0;
      if ((columns.get(pair.to) ?? 0) <= from) {
        columns.set(pair.to, from + 1);
        changed = true;
      }
    }
  }
  return columns;
}

/** Centre of a node in the automatic column grid of its unit, before any saved position. */
export function autoPosition(
  column: number,
  row: number,
  originX: number,
): { x: number; y: number } {
  return {
    x: originX + PADDING_X + column * (NODE_WIDTH + COLUMN_GAP) + NODE_WIDTH / 2,
    y: CANVAS_TOP + HEADER_HEIGHT + PADDING_Y + row * (NODE_HEIGHT + ROW_GAP) + NODE_HEIGHT / 2,
  };
}

/**
 * Box of a unit: it encloses every node it draws, with its header on top, so a node the teacher
 * placed outside the automatic grid widens the unit instead of clipping it. A unit without nodes
 * keeps the minimum box.
 */
export function unitBox(placed: readonly PlacedNode[], originX: number, minWidth: number): UnitBox {
  if (!placed.length) {
    return {
      left: originX,
      top: CANVAS_TOP,
      width: minWidth,
      height: HEADER_HEIGHT + PADDING_Y * 2,
    };
  }
  const halfWidth = (node: PlacedNode): number => (node.width ?? 0) / 2;
  const halfHeight = (node: PlacedNode): number => (node.height ?? 0) / 2;
  const left = Math.min(...placed.map(node => node.x - halfWidth(node))) - PADDING_X;
  const right = Math.max(...placed.map(node => node.x + halfWidth(node))) + PADDING_X;
  const top =
    Math.min(...placed.map(node => node.y - halfHeight(node))) - HEADER_HEIGHT - PADDING_Y;
  const bottom = Math.max(...placed.map(node => node.y + halfHeight(node))) + PADDING_Y;
  return { left, top, width: Math.max(right - left, minWidth), height: bottom - top };
}
