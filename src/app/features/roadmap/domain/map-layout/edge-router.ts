import {
  MAP_METRICS as M,
  type LayoutResult,
  type NodeLayout,
  type RegionLayout,
} from './map-layout';

/** A point in world coordinates, in px. */
export interface Point {
  /** Horizontal position in world px. */
  readonly x: number;
  /** Vertical position in world px. */
  readonly y: number;
}

/** One line to route: a relation, or a group of relations the canvas draws as one. */
export interface RouteEdgeInput {
  /** Route id, echoed in {@link RoutedEdge.id}: a relation key or a group key. */
  readonly id: string;
  /**
   * Node id, or the region itself when the node is hidden by its region's view. Any id missing
   * from {@link LayoutResult.nodes} (the canvas sends `region:<id>`) starts at the region border.
   */
  readonly source: string;
  /** Same as `source`, for the end the arrow points at: a hidden one ends at the region border. */
  readonly target: string;
  /** Region of the source end, whose layout the route leaves from. */
  readonly sourceRegion: string;
  /** Region of the target end, whose layout the route enters. */
  readonly targetRegion: string;
  /** Relations of one kind into one target may share a bus (fan-in). */
  readonly kind: string;
}

/** A routed line: its polyline, its SVG path and where its label goes. */
export interface RoutedEdge {
  /** Same id as the {@link RouteEdgeInput} it comes from. */
  readonly id: string;
  /**
   * Orthogonal polyline from the source port to just before the target port: every segment is
   * horizontal or vertical, with no repeated or collinear points. It stops {@link ARROW_GAP}
   * short of the target, where the arrowhead goes.
   */
  readonly points: readonly Point[];
  /** SVG path with rounded corners and small hops where it crosses earlier relations. */
  readonly d: string;
  /** Middle of the longest horizontal run, never a corner, a crossing or a vertical. */
  readonly label: Point;
  /**
   * Length of that run, in px, without the corners: the canvas only puts a label where it fits
   * with air. 0 when the route has no horizontal run.
   */
  readonly labelRoom: number;
  /** Relations merged on one bus share it; the canvas labels the bus once («3 requisitos»). */
  readonly bundle: string | null;
  /** Number of relations on the bus; 1 for a relation that rides alone. */
  readonly bundleSize: number;
  /** Whether both ends are in different regions. */
  readonly crossesRegions: boolean;
}

/** Space between the arrow tip and the card or border it points at, in px. */
export const ARROW_GAP = 7;
/**
 * Corner radius in px. It is also the clearance a hop keeps from a corner and the part of each
 * run end a label never uses.
 */
const CORNER = 8;
/** Radius in px of the half circle drawn where a horizontal run crosses an earlier vertical. */
const HOP = 4;
/** Distance between parallel tracks of one channel, in px. */
const TRACK = 10;
/** How far a trunk sits from the source column, in px, leaving the long run for the label. */
const TRUNK_INSET = 14;
/** Spread of entry points on a card that receives several separate relations, in px. */
const ENTRY_STEP = 8;
/** Distance in px from a region's side where a relation between regions turns, off the border. */
const SIDE_OFFSET = 14;

/** Side of a card or a region a relation leaves or enters through. */
type Side = 'left' | 'right';

/** A relation classified by the channel it needs, with the layouts its route reads. */
interface Plan {
  /** The relation as received. */
  readonly edge: RouteEdgeInput;
  /**
   * `next`: same band, next column (fan-in bus). `skip`: same band, further right. `other`:
   * same column, backward, another band, another region or a hidden end.
   */
  readonly kind: 'next' | 'skip' | 'other';
  /** Source card; absent when its region's view hides it. */
  readonly src?: NodeLayout;
  /** Target card; absent when its region's view hides it. */
  readonly dst?: NodeLayout;
  /** Region both cards share; absent for relations between regions or with a hidden end. */
  readonly region?: RegionLayout;
}

/**
 * Routes relations as a clean orthogonal diagram on the channels the layout reserved.
 *
 * Rank (which column a card is in) comes from the layout; this router only decides tracks:
 *
 * - **Next column.** Relations into one target from the previous column share a **bus**: a trunk
 *   just after the source column, then one long run into the target — one arrowhead, one label.
 *   Each target gets its own track in the gap, {@link TRACK} pixels apart.
 * - **Skipping columns.** Out through a trunk next to the source, along the free channel between
 *   rows that lies between both cards, and in through a track next to the target. The run never
 *   goes back on x, and only dips to a row channel when a card is in the way.
 * - **Backward and band changes** use the lanes under the bands.
 * - **Entry points.** Separate relations into one card arrive at spread heights, never one pixel.
 * - **Between regions.** Region borders are chosen first (side by side → facing sides; target
 *   below → out at the bottom, in from the nearer side; target above → in from its bottom through
 *   the target's column gap), then node → region port → corridor → region port → node.
 *
 * Crossings with earlier relations get a small hop. Region headers and cards are never crossed.
 *
 * @param edges Lines in drawing order: later ones hop over the verticals of earlier ones, so the
 *   canvas sends prerequisites last to keep them on top.
 * @returns One route per routable input, in input order. An input is dropped when a region is
 *   missing from the layout, when both ends are the same card, or when an end is hidden and both
 *   are in one region.
 */
export function routeEdges(layout: LayoutResult, edges: readonly RouteEdgeInput[]): RoutedEdge[] {
  const gap = layout.columnGap;
  // Classify everything first: buses, tracks and arrivals depend on the whole set.
  const plans = edges.map(edge => plan(layout, edge));

  // Buses: relations into one target from the previous column, per kind.
  const buses = new Map<string, Plan[]>();
  for (const item of plans) {
    if (item.kind !== 'next') continue;
    const key = `bus:${item.edge.target}:${item.edge.kind}`;
    buses.set(key, [...(buses.get(key) ?? []), item]);
  }
  // Tracks in each gap: one per bus or skip trunk, ordered by the target row so they never cross.
  const trackOf = new Map<string, number>();
  const gapUsers = new Map<string, { key: string; order: number }[]>();
  /** Registers `key` once in a gap, ordered by its target's y. */
  const useGap = (gapKey: string, key: string, order: number): void => {
    const users = gapUsers.get(gapKey) ?? [];
    if (!users.some(user => user.key === key)) users.push({ key, order });
    gapUsers.set(gapKey, users);
  };
  // Every member of a bus leaves from the same column, so the first one names the gap.
  for (const [key, members] of buses) {
    const first = members[0];
    useGap(gapKeyOf(first.region!, first.src!), key, first.dst!.y);
  }
  for (const item of plans) {
    if (item.kind !== 'skip') continue;
    useGap(gapKeyOf(item.region!, item.src!), `out:${item.edge.id}`, item.dst!.y);
  }
  for (const users of gapUsers.values()) {
    users.sort((a, b) => a.order - b.order).forEach((user, index) => trackOf.set(user.key, index));
  }
  // Separate arrivals per target card, so arrowheads never stack.
  const arrivals = new Map<string, string[]>();
  for (const item of plans) {
    if (!item.dst) continue;
    const key = item.kind === 'next' ? `bus:${item.edge.target}:${item.edge.kind}` : item.edge.id;
    const list = arrivals.get(item.edge.target) ?? [];
    if (!list.includes(key)) list.push(key);
    arrivals.set(item.edge.target, list);
  }
  /**
   * Vertical offset of an arrival on its target card: arrivals spread {@link ENTRY_STEP} apart
   * around the card's middle, kept 8 px inside its top and bottom edges; a lone one gets 0.
   */
  const entryOffset = (target: string, key: string): number => {
    const list = arrivals.get(target) ?? [];
    const index = list.indexOf(key);
    if (list.length <= 1 || index < 0) return 0;
    const raw = (index - (list.length - 1) / 2) * ENTRY_STEP;
    return Math.max(-M.cardHeight / 2 + 8, Math.min(M.cardHeight / 2 - 8, raw));
  };

  // One allocator for the whole map, so a channel hands out offsets across every plan kind.
  const lanes = new LaneAllocator();
  const routed = plans.flatMap(item => {
    let points: Point[] | null;
    let bundle: string | null = null;
    let bundleSize = 1;
    if (item.kind === 'next') {
      const key = `bus:${item.edge.target}:${item.edge.kind}`;
      const members = buses.get(key) ?? [];
      bundle = members.length > 1 ? key : null;
      bundleSize = members.length;
      points = routeNext(item, gap, trackOf.get(key) ?? 0, entryOffset(item.edge.target, key));
    } else if (item.kind === 'skip') {
      points = routeSkip(
        layout,
        item,
        gap,
        trackOf.get(`out:${item.edge.id}`) ?? 0,
        entryOffset(item.edge.target, item.edge.id),
        lanes,
      );
    } else {
      points = routeOther(
        layout,
        item,
        gap,
        lanes,
        item.dst ? entryOffset(item.edge.target, item.edge.id) : 0,
      );
    }
    // A route that could not be drawn, or collapsed to one point, is dropped.
    return points && points.length >= 2
      ? [{ edge: item.edge, points: simplify(points), bundle, bundleSize }]
      : [];
  });

  // Vertical segments of the routes so far: each later route hops over them.
  const verticals: { x: number; y1: number; y2: number; source: string; bundle: string | null }[] =
    [];
  return routed.map(({ edge, points, bundle, bundleSize }) => {
    // Hops per horizontal run: earlier verticals that cross it clear of its corners, except lines
    // from the same source or the same bus, which share trunks on purpose.
    const hops = new Map<number, number[]>();
    points.forEach((point, index) => {
      const next = points[index + 1];
      if (next?.y !== point.y) return;
      const [x1, x2] = point.x < next.x ? [point.x, next.x] : [next.x, point.x];
      const xs = verticals
        .filter(
          line =>
            line.source !== edge.source &&
            (bundle === null || line.bundle !== bundle) &&
            line.x > x1 + CORNER + HOP &&
            line.x < x2 - CORNER - HOP &&
            point.y > line.y1 + 1 &&
            point.y < line.y2 - 1,
        )
        .map(line => line.x);
      if (xs.length > 0) hops.set(index, xs);
    });
    // Then record this route's verticals for the routes after it.
    points.forEach((point, index) => {
      const next = points[index + 1];
      if (next?.x === point.x) {
        verticals.push({
          x: point.x,
          y1: Math.min(point.y, next.y),
          y2: Math.max(point.y, next.y),
          source: edge.source,
          bundle,
        });
      }
    });
    const anchor = labelAnchor(points, bundle !== null);
    return {
      id: edge.id,
      points,
      d: pathOf(points, hops),
      label: anchor.point,
      labelRoom: anchor.room,
      bundle,
      bundleSize,
      crossesRegions: edge.sourceRegion !== edge.targetRegion,
    };
  });
}

/**
 * Classifies a relation by the channel it needs.
 *
 * Only a forward move inside one band of one region, with both cards shown, is `next` or `skip`;
 * everything else (another region, a hidden end, the same card, same column, backward, another
 * band) is `other`.
 */
function plan(layout: LayoutResult, edge: RouteEdgeInput): Plan {
  const src = layout.nodes.get(edge.source);
  const dst = layout.nodes.get(edge.target);
  if (edge.sourceRegion !== edge.targetRegion || !src || !dst || src === dst) {
    return { edge, kind: 'other', src, dst };
  }
  const region = layout.regions.get(edge.sourceRegion);
  if (!region) return { edge, kind: 'other', src, dst };
  if (src.band === dst.band && dst.column === src.column + 1) {
    return { edge, kind: 'next', src, dst, region };
  }
  if (src.band === dst.band && dst.column > src.column + 1) {
    return { edge, kind: 'skip', src, dst, region };
  }
  return { edge, kind: 'other', src, dst, region };
}

/** Key of the gap right after `node`'s column, in its band of `region`: tracks are per gap. */
function gapKeyOf(region: RegionLayout, node: NodeLayout): string {
  return `${region.x}:${region.y}:${node.band}:${node.column}`;
}

/** Offsets per channel so relations sharing one stay apart; one source keeps one offset. */
class LaneAllocator {
  /** Owners of each channel key, in the order they asked: the index decides the offset. */
  private readonly lanes = new Map<string, Map<string, number>>();

  /**
   * Offset in px of `owner` on `lane`, around the channel's centre line. The first owner gets 0;
   * asking again returns the same offset, so relations of one owner share a track.
   *
   * @param lane Channel key, e.g. `lane:<region x>:<region y>:<band>`.
   * @param owner End the track belongs to: the source id on the way out, the target id on the way
   *   in.
   */
  offset(lane: string, owner: string): number {
    const owners = this.lanes.get(lane) ?? new Map<string, number>();
    this.lanes.set(lane, owners);
    if (!owners.has(owner)) owners.set(owner, owners.size);
    const index = owners.get(owner)!;
    // 0, +1, -1, +2, -2 … around the channel's centre line.
    return Math.ceil(index / 2) * (index % 2 === 1 ? 1 : -1) * TRACK;
  }
}

/** Vertical middle of a card, where its side ports sit. */
const midY = (node: NodeLayout): number => node.y + node.height / 2;

/** Trunk position in the gap after a column, per track; never past the gap's middle. */
function trunkX(src: NodeLayout, gap: number, track: number): number {
  return src.x + src.width + Math.min(TRUNK_INSET + track * TRACK, gap / 2);
}

/**
 * Track in the gap before a column, counted from the target side; like {@link trunkX}, never past
 * the gap's middle.
 */
function arrivalX(dst: NodeLayout, gap: number, track: number): number {
  return dst.x - Math.min(TRUNK_INSET + track * TRACK, gap / 2);
}

/**
 * Free horizontal channel between two rows of a band (above `row`). Derived from the node's own
 * row, so it needs no region data; `row` may be past the last card, and the channel then runs
 * half a row gap under it.
 */
function rowChannelY(node: NodeLayout, row: number): number {
  const bandTop = node.y - node.row * (M.cardHeight + M.rowGap);
  return bandTop + row * (M.cardHeight + M.rowGap) - M.rowGap / 2;
}

/**
 * Centre line of the lane under `band`; a negative band means the entry lane under the header.
 * A band without a lane falls back to the last lane, then to the entry lane.
 */
function laneAt(region: RegionLayout, band: number): number {
  return band < 0
    ? region.topLaneY
    : (region.laneY[band] ?? region.laneY[region.laneY.length - 1] ?? region.topLaneY);
}

/**
 * Next column: trunk next to the source, one long run into the target. A straight line when both
 * middles align, otherwise four points that turn on the bus's trunk.
 *
 * @param track Track of the bus in the gap after the source column.
 * @param entry Vertical offset of the arrival on the target card.
 */
function routeNext(item: Plan, gap: number, track: number, entry: number): Point[] {
  const src = item.src!;
  const dst = item.dst!;
  const sy = midY(src);
  const ty = midY(dst) + entry;
  const start = { x: src.x + src.width, y: sy };
  const end = { x: dst.x - ARROW_GAP, y: ty };
  if (sy === ty) return [start, end];
  const x = trunkX(src, gap, track);
  return [start, { x, y: sy }, { x, y: ty }, end];
}

/**
 * Skipping columns: trunk, the row channel between both cards, arrival track, target.
 *
 * When no card sits on either row between both columns, the run stays on the source row and
 * changes row on the arrival track; only a blocked run drops into a row channel.
 *
 * @param track Track of this relation's trunk in the gap after the source column.
 * @param entry Vertical offset of the arrival on the target card.
 */
function routeSkip(
  layout: LayoutResult,
  item: Plan,
  gap: number,
  track: number,
  entry: number,
  lanes: LaneAllocator,
): Point[] {
  const src = item.src!;
  const dst = item.dst!;
  const sy = midY(src);
  const ty = midY(dst) + entry;
  // Is any card in the straight band between both columns, at either row?
  const blocked = [...layout.nodes.values()].some(
    node =>
      node.regionId === src.regionId &&
      node.band === src.band &&
      node.column > src.column &&
      node.column < dst.column &&
      (node.row === src.row || node.row === dst.row),
  );
  // Out on this relation's trunk; in on the target column's arrival track, shared per target.
  const x1 = trunkX(src, gap, track);
  const x2 =
    arrivalX(dst, gap, 0) -
    lanes.offset(`arrive:${dst.regionId}:${dst.band}:${dst.column}`, item.edge.target);
  if (!blocked && sy === ty)
    return [
      { x: src.x + src.width, y: sy },
      { x: dst.x - ARROW_GAP, y: ty },
    ];
  if (!blocked) {
    return [
      { x: src.x + src.width, y: sy },
      { x: x2, y: sy },
      { x: x2, y: ty },
      { x: dst.x - ARROW_GAP, y: ty },
    ];
  }
  // The row channel between both rows (or the nearer one when they share a row).
  const channelRow = dst.row > src.row ? src.row + 1 : dst.row < src.row ? src.row : src.row + 1;
  const channel =
    rowChannelY(src, channelRow) +
    lanes.offset(`row:${src.regionId}:${src.band}:${channelRow}`, item.edge.source);
  return [
    { x: src.x + src.width, y: sy },
    { x: x1, y: sy },
    { x: x1, y: channel },
    { x: x2, y: channel },
    { x: x2, y: ty },
    { x: dst.x - ARROW_GAP, y: ty },
  ];
}

/**
 * Same column, backward, band changes and relations between regions.
 *
 * @param entry Vertical offset of the arrival on the target card; 0 when the target is hidden.
 * @returns The polyline, or null when a region is missing from the layout or, inside one region,
 *   an end is hidden or both ends are the same card.
 */
function routeOther(
  layout: LayoutResult,
  item: Plan,
  gap: number,
  lanes: LaneAllocator,
  entry: number,
): Point[] | null {
  const { edge, src, dst } = item;
  const R1 = layout.regions.get(edge.sourceRegion);
  const R2 = layout.regions.get(edge.targetRegion);
  if (!R1 || !R2) return null;
  if (edge.sourceRegion !== edge.targetRegion)
    return routeBetween(R1, R2, src, dst, edge, gap, lanes, entry);
  if (!src || !dst || src === dst) return null;
  const region = R1;
  const sy = midY(src);
  const ty = midY(dst) + entry;
  if (src.band === dst.band && dst.column === src.column) {
    // Adjacent rows of one column: a short vertical through the row gap.
    if (Math.abs(dst.row - src.row) === 1) {
      const x = src.x + src.width / 2;
      return dst.row > src.row
        ? [
            { x, y: src.y + src.height },
            { x, y: dst.y - ARROW_GAP },
          ]
        : [
            { x, y: src.y },
            { x, y: dst.y + dst.height + ARROW_GAP },
          ];
    }
    // Farther rows: out on the right, along a trunk, back into the target's right side.
    const x =
      trunkX(src, gap, 0) +
      lanes.offset(`same:${src.regionId}:${src.band}:${src.column}`, edge.source);
    return [
      { x: src.x + src.width, y: sy },
      { x, y: sy },
      { x, y: ty },
      { x: dst.x + dst.width + ARROW_GAP, y: ty },
    ];
  }
  if (src.band === dst.band && dst.column < src.column) {
    // A real backward dependency: out on the left, along the band lane, in on the right.
    const lane =
      laneAt(region, src.band) +
      lanes.offset(`lane:${region.x}:${region.y}:${src.band}`, edge.source);
    const x1 = src.x - TRUNK_INSET;
    const x2 =
      dst.x +
      dst.width +
      TRUNK_INSET +
      lanes.offset(`back:${dst.regionId}:${dst.column}`, edge.target);
    return [
      { x: src.x, y: sy },
      { x: x1, y: sy },
      { x: x1, y: lane },
      { x: x2, y: lane },
      { x: x2, y: ty },
      { x: dst.x + dst.width + ARROW_GAP, y: ty },
    ];
  }
  // Another band: the lane between both bands, then the arrival track before the target.
  const laneBand = dst.band > src.band ? src.band : src.band - 1;
  const lane =
    laneAt(region, laneBand) +
    lanes.offset(`lane:${region.x}:${region.y}:${laneBand}`, edge.source);
  const x1 =
    trunkX(src, gap, 0) +
    lanes.offset(`band-out:${src.regionId}:${src.band}:${src.column}`, edge.source);
  const x2 =
    arrivalX(dst, gap, 0) -
    lanes.offset(`arrive:${dst.regionId}:${dst.band}:${dst.column}`, edge.target);
  return [
    { x: src.x + src.width, y: sy },
    { x: x1, y: sy },
    { x: x1, y: lane },
    { x: x2, y: lane },
    { x: x2, y: ty },
    { x: dst.x - ARROW_GAP, y: ty },
  ];
}

/**
 * Routes a relation between two regions in stages: pick the exit and entry ports from where the
 * regions sit, run from the source card to the exit port, along the corridor between the
 * regions, and from the entry port to the target card.
 *
 * A hidden source leaves from the middle of its region's bottom or side; a hidden target ends
 * {@link ARROW_GAP} outside the entry port on the target's entry lane.
 *
 * @param R1 Source region.
 * @param R2 Target region.
 * @param src Source card, or undefined when it is hidden.
 * @param dst Target card, or undefined when it is hidden.
 * @param entry Vertical offset of the arrival on the target card.
 * @returns The polyline; always at least two points.
 */
function routeBetween(
  R1: RegionLayout,
  R2: RegionLayout,
  src: NodeLayout | undefined,
  dst: NodeLayout | undefined,
  edge: RouteEdgeInput,
  gap: number,
  lanes: LaneAllocator,
  entry: number,
): Point[] {
  const r1Right = R1.x + R1.width;
  const r2Right = R2.x + R2.width;
  const r1Bottom = R1.y + R1.height;
  const r2Bottom = R2.y + R2.height;
  // Packing keeps regions apart, so at least one of these holds.
  const toRight = R2.x >= r1Right;
  const toLeft = r2Right <= R1.x;
  const below = R2.y >= r1Bottom;
  const above = r2Bottom <= R1.y;

  // ---- Stage A: region ports. ------------------------------------------------------------
  // Side by side: facing sides. Target below: out at the bottom. Otherwise the side nearer it.
  const sideBySide = toRight || toLeft;
  const exitSide: Side | 'bottom' = sideBySide
    ? toRight
      ? 'right'
      : 'left'
    : below
      ? 'bottom'
      : nearestSide(R1, R2.x + R2.width / 2);
  const entryFromBottom = !sideBySide && above && !!dst;
  const entrySide: Side = sideBySide
    ? toRight
      ? 'left'
      : 'right'
    : nearestSide(R2, R1.x + R1.width / 2);

  // ---- Stage B: node → source port. ------------------------------------------------------
  const out: Point[] = [];
  let exitPoint: Point;
  if (src) {
    const sy = midY(src);
    const lane =
      laneAt(R1, src.band) + lanes.offset(`lane:${R1.x}:${R1.y}:${src.band}`, edge.source);
    if (exitSide === 'left') {
      // Out on the card's left, down to the band lane, which leads to the left border.
      const x = src.x - TRUNK_INSET;
      out.push({ x: src.x, y: sy }, { x, y: sy }, { x, y: lane });
      exitPoint = { x: R1.x, y: lane };
    } else {
      // Out on the card's right onto a trunk: down to the bottom border, or to the band lane.
      const x =
        trunkX(src, gap, 0) +
        lanes.offset(`exit:${src.regionId}:${src.band}:${src.column}`, edge.source);
      out.push({ x: src.x + src.width, y: sy }, { x, y: sy });
      if (exitSide === 'bottom') {
        exitPoint = { x, y: r1Bottom };
      } else {
        out.push({ x, y: lane });
        exitPoint = { x: exitSide === 'right' ? r1Right : R1.x, y: lane };
      }
    }
  } else {
    // Hidden source: leave from the middle of the region's bottom or side.
    exitPoint =
      exitSide === 'bottom'
        ? { x: R1.x + R1.width / 2, y: r1Bottom }
        : { x: exitSide === 'right' ? r1Right : R1.x, y: R1.y + R1.height / 2 };
  }
  out.push(exitPoint);

  // ---- Target port → node. ---------------------------------------------------------------
  const into: Point[] = [];
  let entryPoint: Point;
  if (entryFromBottom && dst) {
    // Target above: rise into it through its bottom, in the gap before the target column.
    const x =
      arrivalX(dst, gap, 0) -
      lanes.offset(`arrive:${dst.regionId}:${dst.band}:${dst.column}`, edge.target);
    const ty = midY(dst) + entry;
    entryPoint = { x, y: r2Bottom };
    into.push(entryPoint, { x, y: ty }, { x: dst.x - ARROW_GAP, y: ty });
  } else {
    // In through a side on the entry lane under the header, then down the arrival track.
    const entryY = R2.topLaneY + lanes.offset(`top:${R2.x}:${R2.y}`, edge.target);
    const entryX = entrySide === 'left' ? R2.x : r2Right;
    entryPoint = { x: entryX, y: entryY };
    if (dst) {
      const x =
        arrivalX(dst, gap, 0) -
        lanes.offset(`arrive:${dst.regionId}:${dst.band}:${dst.column}`, edge.target);
      const ty = midY(dst) + entry;
      into.push(entryPoint, { x, y: entryY }, { x, y: ty }, { x: dst.x - ARROW_GAP, y: ty });
    } else {
      // Hidden target: stop just outside the port, leaving room for the arrowhead.
      into.push({ x: entryX + (entrySide === 'left' ? -ARROW_GAP : ARROW_GAP), y: entryY });
    }
  }

  // ---- Corridor between both ports. ------------------------------------------------------
  const corridor: Point[] = [];
  if (sideBySide) {
    // One vertical in the middle of the corridor between both regions.
    const middle = toRight ? (r1Right + R2.x) / 2 : (r2Right + R1.x) / 2;
    const x = middle + lanes.offset(`corridor-x:${Math.round(middle)}`, edge.source);
    corridor.push({ x, y: exitPoint.y }, { x, y: entryPoint.y });
  } else if (exitSide === 'bottom') {
    // Target below: across the corridor under the source, then down beside the target's side.
    const middle = (r1Bottom + R2.y) / 2;
    const y = middle + lanes.offset(`corridor-y:${Math.round(middle)}`, edge.source);
    const outside = entrySide === 'left' ? R2.x - SIDE_OFFSET : r2Right + SIDE_OFFSET;
    corridor.push({ x: exitPoint.x, y }, { x: outside, y }, { x: outside, y: entryPoint.y });
  } else if (entryFromBottom) {
    // Out through the side, into the corridor under the target, then straight up into it.
    const middle = (r2Bottom + R1.y) / 2;
    const y = middle + lanes.offset(`corridor-y:${Math.round(middle)}`, edge.source);
    const sideX =
      (exitSide === 'left' ? R1.x - SIDE_OFFSET : r1Right + SIDE_OFFSET) +
      lanes.offset(`side:${exitSide}:${R1.x}`, edge.source);
    corridor.push({ x: sideX, y: exitPoint.y }, { x: sideX, y }, { x: entryPoint.x, y });
  } else {
    // Target above and hidden: up outside both regions, across the corridor between them, then
    // up beside the target to its entry lane.
    const middle = (r2Bottom + R1.y) / 2;
    const sideX =
      exitSide === 'left'
        ? Math.min(R1.x, R2.x) - M.regionGapX / 2
        : Math.max(r1Right, r2Right) + M.regionGapX / 2;
    const outside = entrySide === 'left' ? R2.x - SIDE_OFFSET : r2Right + SIDE_OFFSET;
    corridor.push(
      { x: sideX, y: exitPoint.y },
      { x: sideX, y: middle },
      { x: outside, y: middle },
      { x: outside, y: entryPoint.y },
    );
  }
  return [...out, ...corridor, ...into];
}

/** Side of `region` nearer to the world x `x`. */
function nearestSide(region: RegionLayout, x: number): Side {
  return x < region.x + region.width / 2 ? 'left' : 'right';
}

/**
 * Drops repeated points and merges collinear runs, so corners are only real turns. Only exact
 * horizontal or vertical runs merge, which is all an orthogonal route has.
 */
function simplify(points: readonly Point[]): Point[] {
  const result: Point[] = [];
  for (const point of points) {
    const last = result[result.length - 1];
    if (last?.x === point.x && last.y === point.y) continue;
    const before = result[result.length - 2];
    if (
      before &&
      last &&
      ((before.x === last.x && last.x === point.x) || (before.y === last.y && last.y === point.y))
    ) {
      result[result.length - 1] = point;
      continue;
    }
    result.push(point);
  }
  return result;
}

/**
 * Polyline to an SVG path: rounded corners, and a hop wherever a horizontal run crosses a line.
 *
 * Each corner is a quadratic curve of radius {@link CORNER}, reduced to half of the shorter
 * neighbouring segment so curves never overlap. The path ends exactly on the last point.
 *
 * @param hops Crossing x positions per segment, keyed by the index of the segment's first point.
 */
function pathOf(points: readonly Point[], hops: ReadonlyMap<number, number[]>): string {
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length; index++) {
    const previous = points[index - 1];
    const point = points[index];
    const next = points[index + 1];
    // Hops on the segment that ends here, drawn in the direction of travel.
    const crossings = hops.get(index - 1) ?? [];
    if (crossings.length > 0) {
      const direction = point.x > previous.x ? 1 : -1;
      const ordered = [...crossings].sort((a, b) => (a - b) * direction);
      for (const x of ordered) {
        d += ` L ${x - HOP * direction} ${point.y} A ${HOP} ${HOP} 0 0 ${direction > 0 ? 1 : 0} ${x + HOP * direction} ${point.y}`;
      }
    }
    if (!next) {
      d += ` L ${point.x} ${point.y}`;
      break;
    }
    const radius = Math.min(
      CORNER,
      Math.hypot(point.x - previous.x, point.y - previous.y) / 2,
      Math.hypot(next.x - point.x, next.y - point.y) / 2,
    );
    const before = towards(point, previous, radius);
    const after = towards(point, next, radius);
    d += ` L ${before.x} ${before.y} Q ${point.x} ${point.y} ${after.x} ${after.y}`;
  }
  return d;
}

/** The point `distance` px from `from` towards `to`; `from` itself when both coincide. */
function towards(from: Point, to: Point, distance: number): Point {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  return {
    x: from.x + ((to.x - from.x) / length) * distance,
    y: from.y + ((to.y - from.y) / length) * distance,
  };
}

/**
 * Middle of the longest horizontal run, keeping clear of the corners at both ends. A bus labels
 * its last run (the shared one into the target), so all its members agree on one place.
 *
 * @param bus Whether the route is a member of a bus with more than one relation.
 * @returns The anchor and its room in px (run length minus both corners, never negative). A route
 *   without horizontal runs anchors at the middle of its ends, with no room.
 */
function labelAnchor(points: readonly Point[], bus: boolean): { point: Point; room: number } {
  const runs: { a: Point; b: Point; length: number; index: number }[] = [];
  for (let index = 0; index < points.length - 1; index++) {
    const a = points[index];
    const b = points[index + 1];
    if (a.y === b.y) runs.push({ a, b, length: Math.abs(b.x - a.x) - 2 * CORNER, index });
  }
  if (runs.length === 0) {
    const a = points[0];
    const b = points[points.length - 1];
    return { point: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, room: 0 };
  }
  const chosen = bus
    ? runs[runs.length - 1]
    : runs.reduce((best, run) => (run.length > best.length ? run : best));
  return {
    point: { x: (chosen.a.x + chosen.b.x) / 2, y: chosen.a.y },
    room: Math.max(0, chosen.length),
  };
}
