/**
 * Geometry of the teacher's map, shared by the automatic layout and the boxes.
 *
 * The map draws circular nodes: a circle with the type glyph, the title underneath and the state
 * badges above, inside a unit. Every number here is in canvas units; the layout is pure so it can
 * be tested without a browser.
 */

/** Radius of the circle that carries the type glyph. */
export const NODE_RADIUS = 34;
/** Width of the slot a node occupies: the circle plus the two title lines under it. */
export const NODE_SLOT_WIDTH = 140;
/** Height of the slot: the badges above the circle and the title below it. */
export const NODE_SLOT_HEIGHT = 140;
/** Horizontal gap between two layers of a unit. */
export const COLUMN_GAP = 64;
/** Vertical gap between two rows of a layer. */
export const ROW_GAP = 14;
export const PADDING_X = 24;
export const PADDING_Y = 20;
export const HEADER_HEIGHT = 44;
export const SECTION_GAP = 80;
export const MIN_SECTION_WIDTH = 260;
/** Top of the first row of units, in canvas coordinates. */
export const CANVAS_TOP = 70;
/** Distance the edge keeps from the circle it leaves or reaches, so the arrow head stays clear. */
export const EDGE_ANCHOR_GAP = 4;

/** Centre-to-centre distance between two consecutive layers of a unit. */
export const COLUMN_PITCH = NODE_SLOT_WIDTH + COLUMN_GAP;
/** Centre-to-centre distance between two consecutive rows of a layer. */
export const ROW_PITCH = NODE_SLOT_HEIGHT + ROW_GAP;

/** Two nodes of one unit where the first has to be done before the second. */
export interface NodePair {
  from: string;
  to: string;
}

export interface Point {
  x: number;
  y: number;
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

/** Curve that joins two circular nodes, with the point where its label is drawn. */
export interface EdgeGeometry {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  pathD: string;
  midX: number;
  midY: number;
}

/**
 * Layer of every node of a unit: a node always sits after the ones it requires, so the map shows
 * the order the student has to follow. The layer is the longest prerequisite chain that reaches
 * the node, which keeps a node that requires two others as far right as its deepest predecessor.
 *
 * Iterates until no layer moves, bounded by the number of nodes, so a cycle in the data can never
 * hang the map. Pairs that leave the unit are ignored: they do not order the layers of this one.
 */
export function layoutLayers(
  ids: readonly string[],
  pairs: readonly NodePair[],
): Map<string, number> {
  const layers = new Map<string, number>(ids.map(id => [id, 0]));
  let changed = true;
  let rounds = 0;
  while (changed && rounds < ids.length) {
    changed = false;
    rounds++;
    for (const pair of pairs) {
      if (!layers.has(pair.from) || !layers.has(pair.to)) continue;
      const from = layers.get(pair.from) ?? 0;
      if ((layers.get(pair.to) ?? 0) <= from) {
        layers.set(pair.to, from + 1);
        changed = true;
      }
    }
  }
  return layers;
}

/** Sweeps of the barycenter pass: one down the layers, one back up, repeated. */
const ORDER_SWEEPS = 4;

/**
 * Row of every node inside its layer, ordered by the barycenter of its neighbours so the curves
 * cross as little as possible. A node keeps its relative place when it has no neighbour in the
 * layer the sweep reads, so isolated nodes never jump around.
 *
 * The pass is deterministic: the same ids and pairs always give the same rows.
 */
export function orderWithinLayers(
  ids: readonly string[],
  pairs: readonly NodePair[],
  layers: ReadonlyMap<string, number>,
): Map<string, number> {
  const byLayer = new Map<number, string[]>();
  for (const id of ids) {
    const layer = layers.get(id) ?? 0;
    const list = byLayer.get(layer);
    if (list) list.push(id);
    else byLayer.set(layer, [id]);
  }

  const rows = new Map<string, number>();
  const snapshot = (): void => {
    for (const list of byLayer.values()) {
      list.forEach((id, index) => rows.set(id, index));
    }
  };
  snapshot();

  const neighboursOf = (id: string, incoming: boolean): string[] => {
    const layer = layers.get(id) ?? 0;
    const found: string[] = [];
    for (const pair of pairs) {
      if (incoming ? pair.to !== id : pair.from !== id) continue;
      const other = incoming ? pair.from : pair.to;
      if (!layers.has(other)) continue;
      // Only the adjacent layer orders this one: a jump of two layers says nothing about the row.
      const adjacentLayer = incoming ? layer - 1 : layer + 1;
      if ((layers.get(other) ?? 0) !== adjacentLayer) continue;
      found.push(other);
    }
    return found;
  };

  const layerOrder = [...byLayer.keys()].sort((a, b) => a - b);
  for (let sweep = 0; sweep < ORDER_SWEEPS; sweep++) {
    const incoming = sweep % 2 === 0;
    const sweepOrder = incoming ? layerOrder : [...layerOrder].reverse();
    for (const layer of sweepOrder) {
      const list = byLayer.get(layer) ?? [];
      const barycenter = new Map<string, number>();
      for (const id of list) {
        const neighbours = neighboursOf(id, incoming);
        const positions = neighbours.map(other => rows.get(other) ?? 0);
        const sum = positions.reduce((total, position) => total + position, 0);
        barycenter.set(id, positions.length ? sum / positions.length : (rows.get(id) ?? 0));
      }
      list.sort((a, b) => {
        const byBarycenter = (barycenter.get(a) ?? 0) - (barycenter.get(b) ?? 0);
        return byBarycenter !== 0 ? byBarycenter : (rows.get(a) ?? 0) - (rows.get(b) ?? 0);
      });
    }
    snapshot();
  }

  return rows;
}

/**
 * Centre of a node in the automatic grid of its unit: the layer sets the column, the row sets the
 * height. Slots are wider and taller than the circle, so two nodes never overlap.
 */
export function positionOf(layer: number, row: number, originX: number): Point {
  return {
    x: originX + PADDING_X + layer * COLUMN_PITCH + NODE_SLOT_WIDTH / 2,
    y: CANVAS_TOP + HEADER_HEIGHT + PADDING_Y + row * ROW_PITCH + NODE_SLOT_HEIGHT / 2,
  };
}

/**
 * Layers, rows and positions of a unit in one pass (a small Sugiyama: layer by prerequisite depth,
 * order by barycenter). A node the teacher moved keeps its saved position: it is passed in `saved`
 * and returned untouched, so the unit box grows around it instead of clipping it.
 */
export function layoutUnit(
  ids: readonly string[],
  pairs: readonly NodePair[],
  originX: number,
  saved?: ReadonlyMap<string, Point>,
): Map<string, Point> {
  const layers = layoutLayers(ids, pairs);
  const rows = orderWithinLayers(ids, pairs, layers);
  return new Map(
    ids.map(id => [
      id,
      saved?.get(id) ?? positionOf(layers.get(id) ?? 0, rows.get(id) ?? 0, originX),
    ]),
  );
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

/** Point of a cubic Bezier at `t`, used for the label of an edge. */
function bezierPoint(from: Point, control1: Point, control2: Point, to: Point, t: number): Point {
  const inverse = 1 - t;
  return {
    x:
      inverse ** 3 * from.x +
      3 * inverse ** 2 * t * control1.x +
      3 * inverse * t ** 2 * control2.x +
      t ** 3 * to.x,
    y:
      inverse ** 3 * from.y +
      3 * inverse ** 2 * t * control1.y +
      3 * inverse * t ** 2 * control2.y +
      t ** 3 * to.y,
  };
}

/**
 * Curve from the border of one circle to the border of another, with the point its type label sits
 * on. An edge that goes forward uses horizontal tangents, so it leaves and enters from the side; an
 * edge to an earlier layer dips below both nodes instead of crossing the circles of the row.
 */
export function edgeGeometry(
  from: Point,
  to: Point,
  fromRadius: number = NODE_RADIUS,
  toRadius: number = NODE_RADIUS,
): EdgeGeometry {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  const start: Point = {
    x: from.x + ux * (fromRadius + EDGE_ANCHOR_GAP),
    y: from.y + uy * (fromRadius + EDGE_ANCHOR_GAP),
  };
  const end: Point = {
    x: to.x - ux * (toRadius + EDGE_ANCHOR_GAP),
    y: to.y - uy * (toRadius + EDGE_ANCHOR_GAP),
  };

  let control1: Point;
  let control2: Point;
  if (end.x >= start.x) {
    const reach = Math.max((end.x - start.x) * 0.5, 30);
    control1 = { x: start.x + reach, y: start.y };
    control2 = { x: end.x - reach, y: end.y };
  } else {
    // The curve leaves and enters from the bottom, wide enough to clear the circles between them.
    const bulge = Math.max(start.y, end.y) + Math.abs(start.x - end.x) * 0.25 + 90;
    control1 = { x: start.x + 60, y: bulge };
    control2 = { x: end.x - 60, y: bulge };
  }

  const middle = bezierPoint(start, control1, control2, end, 0.5);
  return {
    x1: start.x,
    y1: start.y,
    x2: end.x,
    y2: end.y,
    pathD: `M ${start.x} ${start.y} C ${control1.x} ${control1.y}, ${control2.x} ${control2.y}, ${end.x} ${end.y}`,
    midX: middle.x,
    midY: middle.y,
  };
}
