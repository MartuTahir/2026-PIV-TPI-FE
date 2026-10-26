import { MAP_METRICS as M } from './map-layout';

export interface PackItem {
  readonly id: string;
  readonly width: number;
  readonly height: number;
}

export interface PackLink {
  readonly source: string;
  readonly target: string;
  /** How many relations join both regions: more weight pulls them closer. */
  readonly weight: number;
}

interface Placed extends PackItem {
  readonly x: number;
  readonly y: number;
}

/**
 * Packs region rectangles into a compact map that respects the flow.
 *
 * Regions are placed in flow order (dependency level, then display order) on a skyline: each
 * candidate position is the lowest free spot at a given x. The chosen spot minimises a cost that
 * adds how deep it sits, how wide the map grows, how far it lands from the regions it is related
 * to (weighted by the number of relations) and how far it moved from its previous position, so a
 * region that grows makes the map reflow without reshuffling everything on every click.
 */
export function packRegions(
  items: readonly PackItem[],
  links: readonly PackLink[],
  previous: ReadonlyMap<string, { x: number; y: number }>,
  aspect: number,
): Map<string, { x: number; y: number }> {
  const order = flowOrder(items, links);
  const area = items.reduce(
    (sum, item) => sum + (item.width + M.regionGapX) * (item.height + M.regionGapY),
    0,
  );
  const widest = Math.max(0, ...items.map(item => item.width));
  const targetWidth = Math.max(widest, Math.sqrt(area * Math.max(0.8, Math.min(aspect, 2.4))));
  const placed: Placed[] = [];
  const neighbours = new Map<string, { id: string; weight: number }[]>();
  for (const link of links) {
    if (link.source === link.target) continue;
    neighbours.set(link.source, [
      ...(neighbours.get(link.source) ?? []),
      { id: link.target, weight: link.weight },
    ]);
    neighbours.set(link.target, [
      ...(neighbours.get(link.target) ?? []),
      { id: link.source, weight: link.weight },
    ]);
  }

  for (const item of order) {
    const xs = new Set<number>([0]);
    for (const other of placed) {
      xs.add(other.x + other.width + M.regionGapX);
      xs.add(other.x);
    }
    const before = previous.get(item.id);
    if (before) xs.add(Math.max(0, before.x));
    let best: { x: number; y: number; cost: number } | null = null;
    for (const x of xs) {
      if (x > 0 && x + item.width > targetWidth) continue;
      const y = lowestFreeY(placed, x, item.width);
      const centreX = x + item.width / 2;
      const centreY = y + item.height / 2;
      let pull = 0;
      for (const neighbour of neighbours.get(item.id) ?? []) {
        const other = placed.find(candidate => candidate.id === neighbour.id);
        if (!other) continue;
        pull +=
          neighbour.weight *
          (Math.abs(centreX - (other.x + other.width / 2)) +
            Math.abs(centreY - (other.y + other.height / 2)));
      }
      const move = before ? Math.abs(x - before.x) + Math.abs(y - before.y) : 0;
      const cost = (y + item.height) * 1.2 + (x + item.width) * 0.25 + pull * 0.35 + move * 0.3;
      if (!best || cost < best.cost) best = { x, y, cost };
    }
    const spot = best ?? { x: 0, y: lowestFreeY(placed, 0, item.width) };
    placed.push({ ...item, x: spot.x, y: spot.y });
  }
  return new Map(placed.map(item => [item.id, { x: item.x, y: item.y }]));
}

/** The lowest y where a rectangle of `width` fits at `x` without touching placed ones. */
function lowestFreeY(placed: readonly Placed[], x: number, width: number): number {
  let y = 0;
  for (const other of placed) {
    const overlapsX =
      x < other.x + other.width + M.regionGapX && other.x < x + width + M.regionGapX;
    if (overlapsX) y = Math.max(y, other.y + other.height + M.regionGapY);
  }
  return y;
}

/** Regions by dependency level (longest path over the links), then by display order. */
function flowOrder(items: readonly PackItem[], links: readonly PackLink[]): PackItem[] {
  const index = new Map(items.map((item, position) => [item.id, position]));
  const level = new Map(items.map(item => [item.id, 0]));
  // Relax in display order a bounded number of times: cycles never loop forever.
  let passes = items.length;
  while (passes-- > 0) {
    let changed = false;
    for (const link of links) {
      if (!index.has(link.source) || !index.has(link.target) || link.source === link.target)
        continue;
      // Only links that go forward in display order raise a level: cycles keep display order.
      if (index.get(link.source)! > index.get(link.target)!) continue;
      const next = level.get(link.source)! + 1;
      if (next > level.get(link.target)!) {
        level.set(link.target, next);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return [...items].sort(
    (a, b) => level.get(a.id)! - level.get(b.id)! || index.get(a.id)! - index.get(b.id)!,
  );
}
