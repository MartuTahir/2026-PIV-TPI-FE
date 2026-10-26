import { InjectionToken } from '@angular/core';

/** A rectangle in map (world) coordinates, top-left based. */
export interface MapRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A region to lay out: all its nodes, and the subset its current view shows. */
export interface LayoutRegionInput {
  readonly id: string;
  /** Every node of the region, in display order: the summary is laid out from the full graph. */
  readonly nodeIds: readonly string[];
  /** Nodes shown by the current view; empty when collapsed. */
  readonly shownIds: readonly string[];
  readonly collapsed: boolean;
}

/** A relation the layout should respect. */
export interface LayoutEdgeInput {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly kind: 'requires' | 'info';
}

export interface LayoutInput {
  readonly regions: readonly LayoutRegionInput[];
  readonly edges: readonly LayoutEdgeInput[];
  /** Dependencies between regions (unit rules), which order the regions on the map. */
  readonly regionLinks: readonly { readonly source: string; readonly target: string }[];
  /** Width / height of the viewport, so the packing aims at a shape that fits it. */
  readonly aspect?: number;
  /** Widest relation label the map may show: column gaps make room for it. */
  readonly labelWidth?: number;
}

/** A placed region with the channels its relations use. */
export interface RegionLayout extends MapRect {
  /** Left edge of each card column, in world coordinates. */
  readonly columnX: readonly number[];
  /** Centre line of the lane under each band of cards. */
  readonly laneY: readonly number[];
  /** Centre line of the entry lane just under the header. */
  readonly topLaneY: number;
}

/** A shown node with its place in its region's grid. */
export interface NodeLayout extends MapRect {
  readonly regionId: string;
  readonly band: number;
  readonly column: number;
  readonly row: number;
}

export interface LayoutResult {
  readonly regions: ReadonlyMap<string, RegionLayout>;
  readonly nodes: ReadonlyMap<string, NodeLayout>;
  readonly width: number;
  readonly height: number;
  /** Gap between card columns actually used, sized for the labels. */
  readonly columnGap: number;
  /** Bounding box of the regions only: what «Ajustar» frames, never stretched by relations. */
  readonly content: MapRect;
}

/**
 * Computes positions only. The map, its regions, cards, relations and interaction never depend on
 * the engine behind it, so another engine (ELK, a custom one) can replace it without a redraw.
 */
export interface MapLayoutEngine {
  calculate(input: LayoutInput): LayoutResult;
}

/** Sizes shared by the layout, the edge router and the canvas, in world pixels. */
export const MAP_METRICS = {
  cardWidth: 208,
  cardHeight: 56,
  /** Region header band; relations never route through it. */
  regionHeader: 52,
  /** Entry lane under the header: relations from other regions come in here. */
  topLane: 22,
  regionPadding: 16,
  /** Smallest gap between card columns; it grows to fit the widest relation label. */
  columnGap: 56,
  /** Widest the gap may grow, so labels never blow regions up. */
  maxColumnGap: 132,
  /** Gap between cards of one column: a free channel for relations that skip columns. */
  rowGap: 24,
  /** Lane under each band of cards, where longer relations travel. */
  bandLane: 30,
  /** Columns per band before the region folds into another band below. */
  maxColumns: 3,
  /** Corridors between regions, where relations between regions travel. */
  regionGapX: 80,
  regionGapY: 72,
  minRegionWidth: 280,
  emptyRegionHeight: 92,
  /** Map margin around everything. */
  margin: 40,
} as const;

/** Engine used by the learning map; provide another to change the layout algorithm. */
export const MAP_LAYOUT_ENGINE = new InjectionToken<MapLayoutEngine>('MAP_LAYOUT_ENGINE');
