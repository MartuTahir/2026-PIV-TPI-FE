import { ARROW_GAP, type BoundedEdgeInput, type Point, type RoutedEdge } from './edge-router';
import type { MapRect } from './map-layout';

/** A side of an endpoint rectangle. */
export type EdgeSide = 'left' | 'right' | 'top' | 'bottom';

/** A user-defined orthogonal route, in world coordinates. */
export interface EdgeCustomRoute {
  readonly geometry?: string;
  readonly sourceSide: EdgeSide;
  readonly targetSide: EdgeSide;
  readonly waypoints: readonly Point[];
  /** Exact endpoints kept from the automatic route; the side centre when absent. */
  readonly start?: Point;
  readonly end?: Point;
}

/** Stable snapshot of every rectangle that determines a custom route. */
export function edgeGeometry(edge: BoundedEdgeInput): string {
  const rect = (box: MapRect): string => [box.x, box.y, box.width, box.height].join(',');
  return JSON.stringify([
    rect(edge.source),
    rect(edge.target),
    rect(edge.frame),
    edge.obstacles.map(rect).sort(),
  ]);
}

/** Centre of a side, optionally offset outward to leave room for the arrowhead. */
export function edgeAnchor(rect: MapRect, side: EdgeSide, gap = 0): Point {
  switch (side) {
    case 'left':
      return { x: rect.x - gap, y: rect.y + rect.height / 2 };
    case 'right':
      return { x: rect.x + rect.width + gap, y: rect.y + rect.height / 2 };
    case 'top':
      return { x: rect.x + rect.width / 2, y: rect.y - gap };
    case 'bottom':
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height + gap };
  }
}

/** Closest side of an endpoint rectangle to a point in world coordinates. */
export function nearestEdgeSide(rect: MapRect, point: Point): EdgeSide {
  const distance = (side: EdgeSide): number => {
    const a = edgeAnchor(rect, side);
    if (side === 'left' || side === 'right') {
      const y = Math.max(rect.y, Math.min(rect.y + rect.height, point.y));
      return Math.hypot(point.x - a.x, point.y - y);
    }
    const x = Math.max(rect.x, Math.min(rect.x + rect.width, point.x));
    return Math.hypot(point.x - x, point.y - a.y);
  };
  return (['left', 'right', 'top', 'bottom'] as const).reduce((best, side) =>
    distance(side) < distance(best) ? side : best,
  );
}

/** Build a custom route or return null if it is no longer safe for the current layout. */
export function buildCustomEdgeRoute(
  edge: BoundedEdgeInput,
  automatic: RoutedEdge,
  custom: EdgeCustomRoute,
): RoutedEdge | null {
  if (
    custom.geometry !== edgeGeometry(edge) ||
    custom.sourceSide !== 'right' ||
    custom.targetSide !== 'left'
  )
    return null;
  const points = [
    custom.start ?? edgeAnchor(edge.source, custom.sourceSide),
    ...custom.waypoints,
    custom.end ?? edgeAnchor(edge.target, custom.targetSide, ARROW_GAP),
  ];
  const boxes = [...edge.obstacles, edge.source, edge.target];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (
      !p ||
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.y) ||
      p.x < edge.frame.x ||
      p.x > edge.frame.x + edge.frame.width ||
      p.y < edge.frame.y ||
      p.y > edge.frame.y + edge.frame.height
    )
      return null;
    if (i === 0) continue;
    const a = points[i - 1];
    if ((a.x !== p.x && a.y !== p.y) || (a.x === p.x && a.y === p.y)) return null;
    if (
      boxes.some(box =>
        a.y === p.y
          ? a.y > box.y &&
            a.y < box.y + box.height &&
            Math.min(a.x, p.x) < box.x + box.width &&
            Math.max(a.x, p.x) > box.x
          : a.x > box.x &&
            a.x < box.x + box.width &&
            Math.min(a.y, p.y) < box.y + box.height &&
            Math.max(a.y, p.y) > box.y,
      )
    )
      return null;
  }
  const first = points[1];
  const last = points[points.length - 2];
  const source = points[0];
  const target = points[points.length - 1];
  const outward = (a: Point, b: Point, side: EdgeSide): boolean =>
    side === 'left'
      ? b.x < a.x && b.y === a.y
      : side === 'right'
        ? b.x > a.x && b.y === a.y
        : side === 'top'
          ? b.y < a.y && b.x === a.x
          : b.y > a.y && b.x === a.x;
  if (!outward(source, first, custom.sourceSide) || !outward(target, last, custom.targetSide))
    return null;
  const horizontal = points
    .slice(1)
    .map((p, i) => ({ a: points[i], b: p }))
    .filter(s => s.a.y === s.b.y)
    .sort((a, b) => Math.abs(b.b.x - b.a.x) - Math.abs(a.b.x - a.a.x))[0];
  return {
    ...automatic,
    points,
    d: points.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' '),
    label: horizontal ? { x: (horizontal.a.x + horizontal.b.x) / 2, y: horizontal.a.y } : points[0],
    labelRoom: horizontal ? Math.max(0, Math.abs(horizontal.b.x - horizontal.a.x) - 16) : 0,
  };
}
