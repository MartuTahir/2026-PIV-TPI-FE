import { layoutDocument, layoutMaps, type LayoutEdgeIdentity } from './roadmap-layout.models';
import type { EdgeCustomRoute } from './map-layout/edge-custom-route';

describe('roadmap layout document conversion', () => {
  const identity: LayoutEdgeIdentity = {
    key: 'REQUIRES:a->b',
    kind: 'REQUIRES',
    sourceType: 'node',
    sourceId: 'a',
    targetType: 'node',
    targetId: 'b',
    relationId: null,
  };
  const route: EdgeCustomRoute = {
    sourceAnchor: { side: 'right', t: 0.5 },
    targetAnchor: { side: 'left', t: 0.5 },
    waypoints: [{ x: 120, y: 25 }],
  };

  it('round trips offsets and routes with endpoint geometry', () => {
    const document = layoutDocument(
      new Map([['r', { x: 3, y: -4 }]]),
      new Map([[identity.key, route]]),
      new Map([[identity.key, identity]]),
    );
    const result = layoutMaps(document);
    expect(result.offsets.get('r')).toEqual({ x: 3, y: -4 });
    expect(result.routes.get(identity.key)).toEqual(route);
  });

  it('skips unknown edges and routes above the waypoint limit', () => {
    const tooLong = { ...route, waypoints: Array.from({ length: 25 }, () => ({ x: 1, y: 2 })) };
    const document = layoutDocument(
      new Map(),
      new Map([
        [identity.key, tooLong],
        ['group', route],
      ]),
      new Map([[identity.key, identity]]),
    );
    expect(document.edges).toEqual([]);
  });
});
