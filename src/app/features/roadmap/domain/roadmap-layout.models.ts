import type { EdgeAnchor, EdgeCustomRoute } from './map-layout/edge-custom-route';
import type { Point } from './map-layout/edge-router';
import type { RegionOffset } from './map-layout/manual-map-layout';

/** Endpoint identities are kept separately from the canvas key for backend validation. */
export interface LayoutEdgeIdentity {
  readonly key: string;
  readonly kind: string;
  readonly sourceType: 'node' | 'section';
  readonly sourceId: string;
  readonly targetType: 'node' | 'section';
  readonly targetId: string;
  readonly relationId: string | null;
}

export interface LayoutEdge extends LayoutEdgeIdentity {
  readonly sourceAnchor: EdgeAnchor;
  readonly targetAnchor: EdgeAnchor;
  readonly waypoints: readonly Point[];
}

export interface RoadmapLayoutDocument {
  readonly regions: readonly {
    readonly regionId: string;
    readonly offsetX: number;
    readonly offsetY: number;
  }[];
  readonly edges: readonly LayoutEdge[];
}

export interface VersionedRoadmapLayout {
  readonly document: RoadmapLayoutDocument;
  readonly etag: string;
}

/** Convert valid canvas state into the bounded shared document. Unknown/grouped edges are skipped. */
export function layoutDocument(
  offsets: ReadonlyMap<string, RegionOffset>,
  routes: ReadonlyMap<string, EdgeCustomRoute>,
  identities: ReadonlyMap<string, LayoutEdgeIdentity>,
): RoadmapLayoutDocument {
  const regions = [...offsets]
    .filter(([, p]) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .map(([regionId, p]) => ({ regionId, offsetX: p.x, offsetY: p.y }));
  const edges: LayoutEdge[] = [];
  for (const [key, route] of routes) {
    const identity = identities.get(key);
    if (!identity || route.waypoints.length > 24) continue;
    edges.push({
      ...identity,
      sourceAnchor: route.sourceAnchor,
      targetAnchor: route.targetAnchor,
      waypoints: route.waypoints,
    });
    if (edges.length === 500) break;
  }
  return { regions, edges };
}

/** Restore the canvas maps; anchors follow current endpoints when drawn. */
export function layoutMaps(document: RoadmapLayoutDocument): {
  offsets: ReadonlyMap<string, RegionOffset>;
  routes: ReadonlyMap<string, EdgeCustomRoute>;
} {
  return {
    offsets: new Map(
      document.regions
        .filter(r => Number.isFinite(r.offsetX) && Number.isFinite(r.offsetY))
        .map(r => [r.regionId, { x: r.offsetX, y: r.offsetY }]),
    ),
    routes: new Map(
      document.edges
        .slice(0, 500)
        .filter(e => e.waypoints.length <= 24)
        .map(e => [
          e.key,
          {
            sourceAnchor: e.sourceAnchor,
            targetAnchor: e.targetAnchor,
            waypoints: e.waypoints,
          },
        ]),
    ),
  };
}
