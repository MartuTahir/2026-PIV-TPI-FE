import { Graph, layout } from '@dagrejs/dagre';

import {
  MAP_METRICS as M,
  type LayoutEdgeInput,
  type LayoutInput,
  type LayoutRegionInput,
  type LayoutResult,
  type MapLayoutEngine,
  type NodeLayout,
  type RegionLayout,
} from './map-layout';
import { packRegions, type PackLink } from './region-packing';

/** A region laid out on its own, relative to its top-left corner. */
interface InnerLayout {
  readonly width: number;
  readonly height: number;
  readonly columnX: readonly number[];
  readonly laneY: readonly number[];
  readonly topLaneY: number;
  readonly nodes: ReadonlyMap<string, Omit<NodeLayout, 'regionId'>>;
}

const STEP_Y = M.cardHeight + M.rowGap;

/**
 * Layout pipeline of the learning map, in this order:
 *
 * 1. **Inside each region**, dagre ranks the whole region graph left to right (prerequisites weigh
 *    more than informational links) and orders each rank to reduce crossings. Cards are then placed
 *    on a dense grid — rank → column, order → row — and folded into bands of at most
 *    {@link M.maxColumns} columns, each with a lane underneath, so a region stays compact and never
 *    grows endlessly wide. A summarised region shows a subset of that same grid (empty columns
 *    removed), so expanding it reveals detail in the same logic instead of a different map.
 * 2. **Measured regions** are packed as rectangles by {@link packRegions}: flow order, related
 *    regions pulled together, previous positions kept when possible.
 *
 * The engine remembers the last positions to keep the map stable between recompositions.
 */
export class DagreLayoutEngine implements MapLayoutEngine {
  private previous = new Map<string, { x: number; y: number }>();

  calculate(input: LayoutInput): LayoutResult {
    const regionOf = new Map<string, string>();
    for (const region of input.regions) {
      for (const id of region.nodeIds) regionOf.set(id, region.id);
    }
    // Room for a label on the run into the next column: trunk inset, label, air, arrow, corners.
    const columnGap = Math.min(
      M.maxColumnGap,
      Math.max(M.columnGap, Math.ceil((input.labelWidth ?? 0) + 49)),
    );
    const inner = new Map(
      input.regions.map(region => [region.id, innerLayout(region, input.edges, columnGap)]),
    );

    // Unit rules weigh more than single relations when pulling regions together.
    const links: PackLink[] = [];
    for (const link of input.regionLinks) {
      links.push({ source: link.source, target: link.target, weight: 3 });
    }
    for (const edge of input.edges) {
      const source = regionOf.get(edge.source);
      const target = regionOf.get(edge.target);
      if (source && target && source !== target) links.push({ source, target, weight: 1 });
    }

    const positions = packRegions(
      input.regions.map(region => ({
        id: region.id,
        width: inner.get(region.id)!.width,
        height: inner.get(region.id)!.height,
      })),
      links,
      this.previous,
      input.aspect ?? 1.6,
    );
    this.previous = new Map(positions);

    const regions = new Map<string, RegionLayout>();
    const nodes = new Map<string, NodeLayout>();
    let right = 0;
    let bottom = 0;
    for (const region of input.regions) {
      const box = inner.get(region.id)!;
      const at = positions.get(region.id) ?? { x: 0, y: 0 };
      const x = M.margin + at.x;
      const y = M.margin + at.y;
      regions.set(region.id, {
        x,
        y,
        width: box.width,
        height: box.height,
        columnX: box.columnX.map(column => x + column),
        laneY: box.laneY.map(lane => y + lane),
        topLaneY: y + box.topLaneY,
      });
      right = Math.max(right, x + box.width);
      bottom = Math.max(bottom, y + box.height);
      for (const [id, node] of box.nodes) {
        nodes.set(id, { ...node, x: x + node.x, y: y + node.y, regionId: region.id });
      }
    }
    return {
      regions,
      nodes,
      width: right + M.margin,
      height: bottom + M.margin,
      columnGap,
      content: { x: M.margin, y: M.margin, width: right - M.margin, height: bottom - M.margin },
    };
  }
}

/** Lays out one region: dagre ranks and orders, then a dense grid folded into bands. */
function innerLayout(
  region: LayoutRegionInput,
  edges: readonly LayoutEdgeInput[],
  columnGap: number,
): InnerLayout {
  const STEP_X = M.cardWidth + columnGap;
  const topLaneY = M.regionHeader + M.topLane / 2;
  if (region.nodeIds.length === 0) {
    return {
      width: M.minRegionWidth,
      height: M.emptyRegionHeight,
      columnX: [],
      laneY: [],
      topLaneY,
      nodes: new Map(),
    };
  }
  if (region.collapsed || region.shownIds.length === 0) {
    return {
      width: M.minRegionWidth,
      height: M.regionHeader,
      columnX: [],
      laneY: [],
      topLaneY,
      nodes: new Map(),
    };
  }

  const members = new Set(region.nodeIds);
  const graph = new Graph();
  graph.setGraph({ rankdir: 'LR', nodesep: M.rowGap, ranksep: columnGap });
  graph.setDefaultEdgeLabel(() => ({}));
  for (const id of region.nodeIds) graph.setNode(id, { width: M.cardWidth, height: M.cardHeight });
  for (const edge of edges) {
    if (!members.has(edge.source) || !members.has(edge.target) || edge.source === edge.target)
      continue;
    graph.setEdge(edge.source, edge.target, {
      weight: edge.kind === 'requires' ? 3 : 1,
      minlen: 1,
    });
  }
  layout(graph);
  const placed = region.nodeIds.map(id => {
    const node = graph.node(id) as { x: number; y: number };
    return { id, x: node.x, y: node.y };
  });
  const minX = Math.min(...placed.map(node => node.x));
  const rankOf = new Map(placed.map(node => [node.id, Math.round((node.x - minX) / STEP_X)]));
  const orderOf = new Map(placed.map(node => [node.id, node.y]));

  // The shown subset keeps the full graph's ranks and order; empty ranks are removed.
  const shown = new Set(region.shownIds);
  const ranks = [
    ...new Set(region.nodeIds.filter(id => shown.has(id)).map(id => rankOf.get(id)!)),
  ].sort((a, b) => a - b);
  const byColumn = ranks.map(rank =>
    region.nodeIds
      .filter(id => shown.has(id) && rankOf.get(id) === rank)
      .sort((a, b) => orderOf.get(a)! - orderOf.get(b)!),
  );

  const bands = Math.ceil(byColumn.length / M.maxColumns);
  const columnsPerBand = Math.min(byColumn.length, M.maxColumns);
  const rowsInBand = Array.from({ length: bands }, (_, band) =>
    Math.max(
      ...byColumn.slice(band * M.maxColumns, (band + 1) * M.maxColumns).map(ids => ids.length),
    ),
  );
  const columnX = Array.from(
    { length: columnsPerBand },
    (_, column) => M.regionPadding + column * STEP_X,
  );
  const bandTop: number[] = [];
  const laneY: number[] = [];
  let top = M.regionHeader + M.topLane;
  for (let band = 0; band < bands; band++) {
    bandTop.push(top);
    const cardsHeight = rowsInBand[band] * STEP_Y - M.rowGap;
    laneY.push(top + cardsHeight + M.bandLane / 2);
    top += cardsHeight + M.bandLane;
  }
  const contentWidth = columnsPerBand * M.cardWidth + (columnsPerBand - 1) * columnGap;
  const width = Math.max(M.minRegionWidth, contentWidth + 2 * M.regionPadding);
  const height = top + M.regionPadding / 2;

  const nodes = new Map<string, Omit<NodeLayout, 'regionId'>>();
  byColumn.forEach((ids, index) => {
    const band = Math.floor(index / M.maxColumns);
    const column = index % M.maxColumns;
    ids.forEach((id, row) => {
      nodes.set(id, {
        x: columnX[column],
        y: bandTop[band] + row * STEP_Y,
        width: M.cardWidth,
        height: M.cardHeight,
        band,
        column,
        row,
      });
    });
  });
  return { width, height, columnX, laneY, topLaneY, nodes };
}
