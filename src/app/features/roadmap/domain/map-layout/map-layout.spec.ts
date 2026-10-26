import { describe, expect, it } from 'vitest';

import { DagreLayoutEngine } from './dagre-layout.engine';
import { routeEdges } from './edge-router';
import { MAP_METRICS as M, type LayoutInput, type MapRect } from './map-layout';

function chain(prefix: string, count: number): { ids: string[]; edges: LayoutInput['edges'] } {
  const ids = Array.from({ length: count }, (_, index) => `${prefix}${index}`);
  return {
    ids,
    edges: ids.slice(1).map((id, index) => ({
      id: `${ids[index]}->${id}`,
      source: ids[index],
      target: id,
      kind: 'requires' as const,
    })),
  };
}

const overlaps = (a: MapRect, b: MapRect): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe('learning map layout pipeline', () => {
  const big = chain('b', 18);
  const small = chain('s', 3);
  const tiny = chain('t', 2);
  const input = (bigShown: string[]): LayoutInput => ({
    regions: [
      { id: 'S', nodeIds: small.ids, shownIds: small.ids, collapsed: false },
      { id: 'B', nodeIds: big.ids, shownIds: bigShown, collapsed: false },
      { id: 'T', nodeIds: tiny.ids, shownIds: tiny.ids, collapsed: false },
      { id: 'E', nodeIds: [], shownIds: [], collapsed: false },
    ],
    edges: [
      ...small.edges,
      ...big.edges,
      ...tiny.edges,
      { id: 's2->b0', source: 's2', target: 'b0', kind: 'requires' },
      { id: 'b17->t0', source: 'b17', target: 't0', kind: 'requires' },
    ],
    regionLinks: [],
    aspect: 1.8,
  });

  it('folds a long region into bands so it never grows past the column limit', () => {
    const result = new DagreLayoutEngine().calculate(input(big.ids));
    const region = result.regions.get('B')!;
    const maxWidth =
      2 * M.regionPadding + M.maxColumns * M.cardWidth + (M.maxColumns - 1) * M.columnGap;

    expect(region.width).toBeLessThanOrEqual(maxWidth);
    expect(region.laneY.length).toBe(Math.ceil(18 / M.maxColumns));
    for (const id of big.ids) {
      const node = result.nodes.get(id)!;
      expect(node.x).toBeGreaterThanOrEqual(region.x);
      expect(node.x + node.width).toBeLessThanOrEqual(region.x + region.width);
      expect(node.y).toBeGreaterThanOrEqual(region.y + M.regionHeader);
      expect(node.y + node.height).toBeLessThanOrEqual(region.y + region.height);
    }
  });

  it('packs regions without overlaps, keeps the empty one compact and reflows on expand', () => {
    const engine = new DagreLayoutEngine();
    const summary = engine.calculate(input(big.ids.slice(0, 4)));
    const expanded = engine.calculate(input(big.ids));
    for (const result of [summary, expanded]) {
      const rects = [...result.regions.values()];
      rects.forEach((a, i) => rects.slice(i + 1).forEach(b => expect(overlaps(a, b)).toBe(false)));
      expect(result.regions.get('E')!.height).toBe(M.emptyRegionHeight);
    }
    // Expanding makes the region taller, and the map stays reasonably compact around it.
    expect(expanded.regions.get('B')!.height).toBeGreaterThan(summary.regions.get('B')!.height);
    const area = (r: MapRect): number => r.width * r.height;
    const used = [...expanded.regions.values()].reduce((sum, r) => sum + area(r), 0);
    expect(used / area(expanded.content)).toBeGreaterThan(0.35);
  });

  it('routes every relation without crossing a region header or a card', () => {
    const result = new DagreLayoutEngine().calculate(input(big.ids));
    const regionOf = (id: string): string => result.nodes.get(id)!.regionId;
    const edges = input(big.ids).edges.map(edge => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceRegion: regionOf(edge.source),
      targetRegion: regionOf(edge.target),
      kind: edge.kind,
    }));
    const routes = routeEdges(result, edges);

    expect(routes).toHaveLength(edges.length);
    const headers = [...result.regions.values()].map(region => ({
      x: region.x,
      y: region.y,
      width: region.width,
      height: M.regionHeader,
    }));
    for (const route of routes) {
      route.points.slice(0, -1).forEach((point, index) => {
        const next = route.points[index + 1];
        const segment = {
          x: Math.min(point.x, next.x) + 0.5,
          y: Math.min(point.y, next.y) + 0.5,
          width: Math.max(1, Math.abs(next.x - point.x) - 1),
          height: Math.max(1, Math.abs(next.y - point.y) - 1),
        };
        for (const header of headers) expect(overlaps(segment, header)).toBe(false);
      });
      expect(route.d.startsWith('M ')).toBe(true);
    }
  });

  it('merges a fan-in into one bus and never routes backwards to the next column', () => {
    const fan: LayoutInput = {
      regions: [
        {
          id: 'F',
          nodeIds: ['a', 'b', 'c', 'z'],
          shownIds: ['a', 'b', 'c', 'z'],
          collapsed: false,
        },
      ],
      edges: ['a', 'b', 'c'].map(id => ({
        id: id + '->z',
        source: id,
        target: 'z',
        kind: 'requires' as const,
      })),
      regionLinks: [],
      labelWidth: 60,
    };
    const result = new DagreLayoutEngine().calculate(fan);
    const routes = routeEdges(
      result,
      fan.edges.map(edge => ({ ...edge, sourceRegion: 'F', targetRegion: 'F' })),
    );

    expect(new Set(routes.map(route => route.bundle))).toEqual(new Set(['bus:z:requires']));
    const lastRuns = routes.map(route =>
      route.points
        .slice(-2)
        .map(point => point.y)
        .join(','),
    );
    expect(new Set(lastRuns).size).toBe(1);
    for (const route of routes) {
      route.points.slice(1).forEach((point, index) => {
        expect(point.x).toBeGreaterThanOrEqual(route.points[index].x);
      });
    }
    expect(routes[0].labelRoom).toBeGreaterThan(60);
    expect(result.columnGap).toBeGreaterThanOrEqual(100);
  });
});
