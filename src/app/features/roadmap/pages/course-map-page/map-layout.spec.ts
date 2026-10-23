import { describe, expect, it } from 'vitest';

import {
  autoPosition,
  CANVAS_TOP,
  HEADER_HEIGHT,
  layoutColumns,
  NODE_HEIGHT,
  NODE_WIDTH,
  PADDING_Y,
  unitBox,
} from './map-layout';

describe('map-layout', () => {
  describe('layoutColumns', () => {
    it('puts a node after the one it requires', () => {
      const columns = layoutColumns(['a', 'b'], [{ from: 'a', to: 'b' }]);

      expect(columns.get('a')).toBe(0);
      expect(columns.get('b')).toBe(1);
    });

    it('keeps the longest chain when a node requires two others', () => {
      const columns = layoutColumns(
        ['a', 'b', 'c'],
        [
          { from: 'a', to: 'b' },
          { from: 'b', to: 'c' },
          { from: 'a', to: 'c' },
        ],
      );

      expect(columns.get('c')).toBe(2);
    });

    it('ignores the pairs that leave the unit, so a unit is laid out on its own', () => {
      const columns = layoutColumns(['a'], [{ from: 'other', to: 'a' }]);

      expect(columns.get('a')).toBe(0);
    });

    it('stops on a cycle instead of hanging the map', () => {
      const columns = layoutColumns(
        ['a', 'b'],
        [
          { from: 'a', to: 'b' },
          { from: 'b', to: 'a' },
        ],
      );

      expect(columns.size).toBe(2);
    });
  });

  describe('autoPosition', () => {
    it('lays the columns out to the right and the rows underneath, from the unit origin', () => {
      const first = autoPosition(0, 0, 0);
      const secondColumn = autoPosition(1, 0, 0);
      const secondRow = autoPosition(0, 1, 0);
      const nextUnit = autoPosition(0, 0, 500);

      expect(secondColumn.x - first.x).toBe(NODE_WIDTH + 50);
      expect(secondRow.y).toBeGreaterThan(first.y);
      expect(nextUnit.x - first.x).toBe(500);
      // The automatic cell never sits on the top edge of the canvas: the unit header needs it.
      expect(first.y).toBeGreaterThan(CANVAS_TOP + HEADER_HEIGHT);
    });
  });

  describe('unitBox', () => {
    it('encloses every node of the unit, header on top', () => {
      const nodes = [
        { x: 100, y: 200, width: NODE_WIDTH, height: NODE_HEIGHT },
        { x: 900, y: 520, width: NODE_WIDTH, height: NODE_HEIGHT },
      ];

      const box = unitBox(nodes, 0, 260);

      expect(box.left).toBe(100 - NODE_WIDTH / 2 - 24);
      expect(box.left + box.width).toBe(900 + NODE_WIDTH / 2 + 24);
      expect(box.top).toBe(200 - NODE_HEIGHT / 2 - HEADER_HEIGHT - PADDING_Y);
      expect(box.top + box.height).toBe(520 + NODE_HEIGHT / 2 + PADDING_Y);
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
});
