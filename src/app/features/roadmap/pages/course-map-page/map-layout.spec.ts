import { describe, expect, it } from 'vitest';

import { flatRule, ruleGroup, ruleLeaf } from '../../domain/rule-tree';
import {
  EDGE_ANCHOR_GAP,
  edgeGeometry,
  layoutCollapsedRing,
  layoutForceNodes,
  layoutUnitCircles,
  NODE_RADIUS,
  NODE_SLOT_HEIGHT,
  NODE_SLOT_WIDTH,
  nodeRuleSummary,
  parallelLanes,
  parallelOffset,
  unitRadiusOf,
  visibleEdgeLabels,
  type EdgeLabelCandidate,
  type NodePair,
} from './map-layout';

const WORDS = { AND: 'y', OR: 'o' };

function expectNoOverlap(points: readonly { x: number; y: number }[]): void {
  for (let a = 0; a < points.length; a++) {
    for (let b = a + 1; b < points.length; b++) {
      const overlapsX = Math.abs(points[a].x - points[b].x) < NODE_SLOT_WIDTH;
      const overlapsY = Math.abs(points[a].y - points[b].y) < NODE_SLOT_HEIGHT;
      expect(overlapsX && overlapsY).toBe(false);
    }
  }
}

describe('map-layout', () => {
  describe('layoutCollapsedRing', () => {
    it('orders the collapsed units around one circle, without overlaps', () => {
      const ids = ['u1', 'u2', 'u3', 'u4', 'u5'];
      const centers = layoutCollapsedRing(ids);

      const points = ids.map(id => centers.get(id)!);
      const radius = Math.hypot(points[0].x, points[0].y);
      for (const point of points) {
        expect(Math.hypot(point.x, point.y)).toBeCloseTo(radius, 5);
      }

      for (let index = 0; index < points.length; index++) {
        const next = points[(index + 1) % points.length];
        expect(Math.hypot(next.x - points[index].x, next.y - points[index].y)).toBeGreaterThan(
          2 * 58,
        );
      }
    });

    it('keeps a single collapsed unit at the centre', () => {
      expect(layoutCollapsedRing(['only'])).toEqual(new Map([['only', { x: 0, y: 0 }]]));
    });
  });

  describe('layoutForceNodes', () => {
    const ids = ['hub', ...Array.from({ length: 11 }, (_, index) => `n-${index}`)];
    const pairs: NodePair[] = ids.slice(1).map(id => ({ from: 'hub', to: id }));

    it('lays a unit out the same way every time it is called', () => {
      const first = layoutForceNodes(ids, pairs, { seed: 42, center: { x: 10, y: 20 } });
      const second = layoutForceNodes(ids, pairs, { seed: 42, center: { x: 10, y: 20 } });

      expect([...first.entries()]).toEqual([...second.entries()]);
    });

    it('never lets two slots of the unit overlap, not even with many nodes', () => {
      const placed = [...layoutForceNodes(ids, pairs, { seed: 7 }).values()];

      expect(placed).toHaveLength(ids.length);
      expectNoOverlap(placed);
    });

    it('pulls a required node to the right of the one that unlocks it', () => {
      const placed = layoutForceNodes(['a', 'b'], [{ from: 'a', to: 'b' }], { seed: 3 });

      expect(placed.get('b')?.x).toBeGreaterThan(placed.get('a')?.x ?? 0);
    });

    it('keeps the position the teacher saved and lays the rest out around it', () => {
      const saved = new Map([['b', { x: 940, y: 520 }]]);

      const placed = layoutForceNodes(['a', 'b'], [{ from: 'a', to: 'b' }], {
        seed: 1,
        center: { x: 100, y: 100 },
        saved,
      });

      expect(placed.get('b')).toEqual({ x: 940, y: 520 });
      expect(placed.get('a')).not.toEqual({ x: 940, y: 520 });
    });

    it('places the unit around the centre it was given', () => {
      const points = [...layoutForceNodes(['a', 'b', 'c'], [], { seed: 5 }).values()];
      const cx = points.reduce((sum, point) => sum + point.x, 0) / points.length;
      const cy = points.reduce((sum, point) => sum + point.y, 0) / points.length;
      const moved = [
        ...layoutForceNodes(['a', 'b', 'c'], [], { seed: 5, center: { x: 500, y: 400 } }).values(),
      ];
      const movedCx = moved.reduce((sum, point) => sum + point.x, 0) / moved.length;
      const movedCy = moved.reduce((sum, point) => sum + point.y, 0) / moved.length;

      expect(movedCx - cx).toBeCloseTo(500, 5);
      expect(movedCy - cy).toBeCloseTo(400, 5);
    });
  });

  describe('unitRadiusOf', () => {
    it('wraps how far the layout spread the nodes, with a floor for an empty unit', () => {
      expect(unitRadiusOf(900)).toBeGreaterThan(unitRadiusOf(100));
      // A unit always has room for its title, even when it has no nodes.
      expect(unitRadiusOf(0)).toBeGreaterThan(0);
    });
  });

  describe('layoutUnitCircles', () => {
    const units = [
      { id: 'u1', radius: 180 },
      { id: 'u2', radius: 150 },
      { id: 'u3', radius: 200 },
      { id: 'u4', radius: 120 },
      { id: 'u5', radius: 170 },
    ];

    it('places the units apart from each other', () => {
      const centers = layoutUnitCircles(units, { seed: 11, gap: 40 });

      for (let a = 0; a < units.length; a++) {
        for (let b = a + 1; b < units.length; b++) {
          const first = centers.get(units[a].id);
          const second = centers.get(units[b].id);
          if (!first || !second) throw new Error('unit without centre');
          const distance = Math.hypot(first.x - second.x, first.y - second.y);
          expect(distance).toBeGreaterThanOrEqual(units[a].radius + units[b].radius);
        }
      }
    });

    it('surrounds the centre instead of lining the units up in a grid', () => {
      const centers = [...layoutUnitCircles(units, { seed: 11 }).values()];
      const rows = new Set(centers.map(center => Math.round(center.y)));

      expect(rows.size).toBeGreaterThan(2);
      expect(centers.every(center => Math.hypot(center.x, center.y) > 100)).toBe(true);
    });

    it('is deterministic', () => {
      const first = layoutUnitCircles(units, { seed: 9 });
      const second = layoutUnitCircles(units, { seed: 9 });

      expect([...first.entries()]).toEqual([...second.entries()]);
    });
  });

  describe('parallel edges', () => {
    it('separates the edges that join the same pair of nodes', () => {
      const lanes = parallelLanes([
        { id: 'a', source: 'one', target: 'two' },
        { id: 'b', source: 'one', target: 'two' },
        { id: 'c', source: 'one', target: 'two' },
        { id: 'd', source: 'three', target: 'four' },
      ]);

      expect(new Set([lanes.get('a'), lanes.get('b'), lanes.get('c')]).size).toBe(3);
      expect(lanes.get('d')).toBe(0);
      // Symmetric around the straight line, so the middle arrow is not the only one that fits.
      expect((lanes.get('a') ?? 0) + (lanes.get('c') ?? 0)).toBeCloseTo(0, 5);
    });

    it('groups the same pair even when the arrows go in opposite directions', () => {
      const lanes = parallelLanes([
        { id: 'there', source: 'one', target: 'two' },
        { id: 'back', source: 'two', target: 'one' },
      ]);

      expect(lanes.get('there')).not.toBe(lanes.get('back'));
      expect(parallelOffset(0, 1)).toBe(0);
    });

    it('bows the curve of a parallel edge away from the straight one', () => {
      const straight = edgeGeometry({ x: 0, y: 0 }, { x: 300, y: 0 });
      const bowed = edgeGeometry({ x: 0, y: 0 }, { x: 300, y: 0 }, NODE_RADIUS, NODE_RADIUS, 26);

      expect(bowed.pathD).not.toBe(straight.pathD);
      expect(bowed.midY).not.toBeCloseTo(straight.midY, 1);
      // The arrow still leaves and reaches each circle.
      expect(straight.x1).toBe(NODE_RADIUS + EDGE_ANCHOR_GAP);
      expect(bowed.x1).toBe(straight.x1);
    });
  });

  describe('visibleEdgeLabels', () => {
    const candidate = (id: string, x: number, y: number): EdgeLabelCandidate => ({
      id,
      x,
      y,
      width: 90,
    });

    it('hides a label that would cover another one', () => {
      const visible = visibleEdgeLabels([candidate('a', 100, 100), candidate('b', 110, 105)], []);

      expect(visible.has('a')).toBe(true);
      expect(visible.has('b')).toBe(false);
    });

    it('keeps the labels that have room and nudges a slightly crowded one', () => {
      const visible = visibleEdgeLabels([candidate('a', 100, 100), candidate('b', 400, 300)], []);

      expect(visible).toEqual(new Set(['a', 'b']));
    });

    it('avoids the boxes of the nodes', () => {
      const visible = visibleEdgeLabels(
        [candidate('a', 100, 100)],
        [{ x: 50, y: 80, width: 100, height: 40 }],
      );

      expect(visible.size).toBe(0);
    });
  });

  describe('nodeRuleSummary', () => {
    const nameOf = (id: string): string => ({ a: 'A', b: 'B', c: 'C' })[id] ?? id;

    it('writes the rule in words with the XP it also asks for', () => {
      const rule = ruleGroup(
        'AND',
        [ruleLeaf('a'), ruleGroup('OR', [ruleLeaf('b'), ruleLeaf('c')])],
        200,
      );

      expect(nodeRuleSummary(rule, nameOf, WORDS)).toBe('A y (B o C) · 200 XP');
    });

    it('writes a flat rule without inventing an XP', () => {
      expect(nodeRuleSummary(flatRule('OR', ['a', 'b']), nameOf, WORDS)).toBe('A o B');
    });

    it('says nothing when the node has no rule', () => {
      expect(nodeRuleSummary(undefined, nameOf, WORDS)).toBeUndefined();
    });
  });
});
