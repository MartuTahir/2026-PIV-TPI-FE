import { describe, expect, it } from 'vitest';

import {
  CANVAS_TOP,
  COLUMN_PITCH,
  EDGE_ANCHOR_GAP,
  edgeGeometry,
  HEADER_HEIGHT,
  layoutLayers,
  layoutUnit,
  NODE_RADIUS,
  NODE_SLOT_HEIGHT,
  NODE_SLOT_WIDTH,
  orderWithinLayers,
  PADDING_X,
  PADDING_Y,
  positionOf,
  ROW_PITCH,
  unitBox,
} from './map-layout';

describe('map-layout', () => {
  describe('layoutLayers', () => {
    it('puts a node in the layer after the one it requires', () => {
      const layers = layoutLayers(['a', 'b'], [{ from: 'a', to: 'b' }]);

      expect(layers.get('a')).toBe(0);
      expect(layers.get('b')).toBe(1);
    });

    it('keeps the longest chain when a node requires two others', () => {
      const layers = layoutLayers(
        ['a', 'b', 'c'],
        [
          { from: 'a', to: 'b' },
          { from: 'b', to: 'c' },
          { from: 'a', to: 'c' },
        ],
      );

      expect(layers.get('c')).toBe(2);
    });

    it('ignores the pairs that leave the unit, so a unit is laid out on its own', () => {
      const layers = layoutLayers(['a'], [{ from: 'other', to: 'a' }]);

      expect(layers.get('a')).toBe(0);
    });

    it('stops on a cycle instead of hanging the map', () => {
      const layers = layoutLayers(
        ['a', 'b'],
        [
          { from: 'a', to: 'b' },
          { from: 'b', to: 'a' },
        ],
      );

      expect(layers.size).toBe(2);
    });

    it('gives every node of a wide unit a layer of its own', () => {
      const ids = Array.from({ length: 40 }, (_, index) => `n-${index}`);
      const pairs = ids.slice(0, -1).map((id, index) => ({ from: id, to: ids[index + 1] }));

      const layers = layoutLayers(ids, pairs);

      expect(layers.get('n-0')).toBe(0);
      expect(layers.get('n-39')).toBe(39);
    });
  });

  describe('orderWithinLayers', () => {
    const rowsOf = (
      ids: readonly string[],
      pairs: readonly { from: string; to: string }[],
    ): Map<string, number> => orderWithinLayers(ids, pairs, layoutLayers(ids, pairs));

    it('crosses the layers for the barycenter, not for the order the nodes arrived in', () => {
      // `a` and `b` arrive first, but `a` leads to `d` and `b` leads to `c`: keeping the arrival
      // order would draw both edges crossing.
      const rows = rowsOf(
        ['a', 'b', 'c', 'd'],
        [
          { from: 'b', to: 'c' },
          { from: 'a', to: 'd' },
        ],
      );

      expect(rows.get('d')).toBeLessThan(rows.get('c') ?? 0);
    });

    it('keeps the relative order of the nodes without neighbours in the swept layer', () => {
      const rows = rowsOf(['a', 'b', 'c'], []);

      expect(rows.get('a')).toBe(0);
      expect(rows.get('b')).toBe(1);
      expect(rows.get('c')).toBe(2);
    });

    it('only orders by the adjacent layer, so a jump of two layers does not move a row', () => {
      const rows = rowsOf(
        ['a', 'b', 'c'],
        [
          { from: 'a', to: 'b' },
          { from: 'b', to: 'c' },
        ],
      );

      expect(rows.size).toBe(3);
      expect(rows.get('a')).toBe(0);
    });
  });

  describe('positionOf', () => {
    it('lays the layers out to the right and the rows underneath, from the unit origin', () => {
      const first = positionOf(0, 0, 0);
      const secondLayer = positionOf(1, 0, 0);
      const secondRow = positionOf(0, 1, 0);
      const nextUnit = positionOf(0, 0, 500);

      expect(secondLayer.x - first.x).toBe(COLUMN_PITCH);
      expect(secondRow.y - first.y).toBe(ROW_PITCH);
      expect(nextUnit.x - first.x).toBe(500);
      // The automatic cell never sits on the top edge of the canvas: the unit header needs it.
      expect(first.y).toBeGreaterThan(CANVAS_TOP + HEADER_HEIGHT);
    });
  });

  describe('layoutUnit', () => {
    it('gives every node a slot: no two circles overlap, not even with many nodes', () => {
      const ids = ['hub', ...Array.from({ length: 11 }, (_, index) => `n-${index}`)];
      // One hub and eleven siblings in the same layer: the widest case of a unit row.
      const pairs = ids.slice(1).map(id => ({ from: 'hub', to: id }));

      const placed = [...layoutUnit(ids, pairs, 0).values()];

      for (let a = 0; a < placed.length; a++) {
        for (let b = a + 1; b < placed.length; b++) {
          const overlapsX = Math.abs(placed[a].x - placed[b].x) < NODE_SLOT_WIDTH;
          const overlapsY = Math.abs(placed[a].y - placed[b].y) < NODE_SLOT_HEIGHT;
          expect(overlapsX && overlapsY).toBe(false);
        }
      }
    });

    it('keeps a saved position of the teacher and lays the rest out', () => {
      const saved = new Map([['b', { x: 940, y: 520 }]]);

      const placed = layoutUnit(['a', 'b'], [{ from: 'a', to: 'b' }], 0, saved);

      expect(placed.get('b')).toEqual({ x: 940, y: 520 });
      expect(placed.get('a')).toEqual(positionOf(0, 0, 0));
    });

    it('keeps every node inside the width its unit reports', () => {
      const placed = layoutUnit(['a', 'b'], [{ from: 'a', to: 'b' }], 0);
      const points = [...placed.values()];

      for (const point of points) {
        expect(point.x).toBeGreaterThanOrEqual(PADDING_X + NODE_SLOT_WIDTH / 2);
        expect(point.y).toBeGreaterThanOrEqual(CANVAS_TOP + HEADER_HEIGHT + PADDING_Y);
      }
    });
  });

  describe('unitBox', () => {
    it('encloses every node of the unit, header on top', () => {
      const nodes = [
        { x: 100, y: 200, width: NODE_SLOT_WIDTH, height: NODE_SLOT_HEIGHT },
        { x: 900, y: 520, width: NODE_SLOT_WIDTH, height: NODE_SLOT_HEIGHT },
      ];

      const box = unitBox(nodes, 0, 260);

      expect(box.left).toBe(100 - NODE_SLOT_WIDTH / 2 - 24);
      expect(box.left + box.width).toBe(900 + NODE_SLOT_WIDTH / 2 + 24);
      expect(box.top).toBe(200 - NODE_SLOT_HEIGHT / 2 - HEADER_HEIGHT - PADDING_Y);
      expect(box.top + box.height).toBe(520 + NODE_SLOT_HEIGHT / 2 + PADDING_Y);
    });

    it('keeps the minimum box of a unit without nodes', () => {
      const box = unitBox([], 320, 260);

      expect(box).toEqual({
        left: 320,
        top: CANVAS_TOP,
        width: 260,
        height: HEADER_HEIGHT + PADDING_Y * 2,
      });
    });
  });

  describe('edgeGeometry', () => {
    it('leaves and reaches the border of each circle, never its centre', () => {
      const geometry = edgeGeometry({ x: 0, y: 0 }, { x: 300, y: 0 });

      expect(geometry.x1).toBe(NODE_RADIUS + EDGE_ANCHOR_GAP);
      expect(geometry.x2).toBe(300 - NODE_RADIUS - EDGE_ANCHOR_GAP);
      expect(geometry.y1).toBe(0);
      expect(geometry.y2).toBe(0);
    });

    it('draws a curve with the label point between the two nodes', () => {
      const geometry = edgeGeometry({ x: 0, y: 0 }, { x: 300, y: 120 });

      expect(geometry.pathD.startsWith('M ')).toBe(true);
      expect(geometry.pathD).toContain(' C ');
      expect(geometry.midX).toBeGreaterThan(geometry.x1);
      expect(geometry.midX).toBeLessThan(geometry.x2);
      expect(geometry.midY).toBeGreaterThan(0);
      expect(geometry.midY).toBeLessThan(120);
    });

    it('dips below both nodes when the edge goes back to an earlier layer', () => {
      const geometry = edgeGeometry({ x: 300, y: 0 }, { x: 0, y: 0 });

      expect(geometry.midY).toBeGreaterThan(0);
    });
  });
});
