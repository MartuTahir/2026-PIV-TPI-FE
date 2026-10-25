import { describe, expect, it } from 'vitest';

import { nodeAtPoint, planNodeDrop, unitAtPoint, type DropNode, type DropUnit } from './map-drag';
import { NODE_SLOT_HEIGHT, NODE_SLOT_WIDTH } from './map-layout';

const UNITS: DropUnit[] = [
  { id: 'u1', cx: -400, cy: 0, radius: 220 },
  { id: 'u2', cx: 400, cy: 0, radius: 220 },
];

const NODES: DropNode[] = [
  { id: 'a', sectionId: 'u1', x: -400, y: 0 },
  { id: 'b', sectionId: 'u1', x: -400 + NODE_SLOT_WIDTH, y: 0 },
  { id: 'c', sectionId: 'u2', x: 400, y: 0 },
];

describe('map-drag', () => {
  describe('unitAtPoint', () => {
    it('finds the unit whose circle holds the point', () => {
      expect(unitAtPoint(UNITS, { x: 420, y: 20 })?.id).toBe('u2');
    });

    it('returns null outside every unit', () => {
      expect(unitAtPoint(UNITS, { x: 0, y: 900 })).toBeNull();
    });
  });

  describe('nodeAtPoint', () => {
    it('finds the sibling under the point and never the dragged node itself', () => {
      expect(nodeAtPoint(NODES, { x: -260, y: 0 }, 'a')?.id).toBe('b');
      expect(nodeAtPoint(NODES, { x: -400, y: NODE_SLOT_HEIGHT }, 'a')).toBeNull();
    });
  });

  describe('planNodeDrop', () => {
    it('swaps a node dropped on a sibling of its own unit', () => {
      const plan = planNodeDrop(NODES[0], { x: NODES[1].x, y: NODES[1].y }, NODES, UNITS);

      expect(plan).toEqual({ kind: 'swap', sectionId: 'u1', targetNodeId: 'b' });
    });

    it('moves a node dropped inside another unit', () => {
      const plan = planNodeDrop(NODES[0], { x: 380, y: 40 }, NODES, UNITS);

      expect(plan).toEqual({ kind: 'move', sectionId: 'u1', targetSectionId: 'u2' });
    });

    it('refuses a node dropped outside every unit', () => {
      const plan = planNodeDrop(NODES[0], { x: 0, y: 900 }, NODES, UNITS);

      expect(plan).toEqual({ kind: 'reject' });
    });

    it('does nothing when it is dropped on the empty space of its own unit', () => {
      const plan = planNodeDrop(NODES[0], { x: -400, y: -180 }, NODES, UNITS);

      expect(plan).toEqual({ kind: 'none' });
    });
  });
});
