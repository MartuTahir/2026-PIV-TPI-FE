import { describe, expect, it } from 'vitest';

import { flatRule, ruleGroup, ruleLeaf } from '../../domain/rule-tree';
import {
  nodeAtPoint,
  planNodeDrop,
  swapRuleChoices,
  unitAtPoint,
  type DropNode,
  type DropUnit,
} from './map-drag';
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

  describe('swapRuleChoices', () => {
    it('crosses the flat rules of both siblings', () => {
      const choices = swapRuleChoices(
        { id: 'a', mode: 'AND', prerequisiteIds: ['x'] },
        { id: 'b', mode: 'OR', prerequisiteIds: ['y', 'z'] },
      );

      expect(choices.first).toEqual({ mode: 'OR', prerequisiteIds: ['y', 'z'] });
      expect(choices.second).toEqual({ mode: 'AND', prerequisiteIds: ['x'] });
    });

    it('clears the rule of the node that receives the empty one', () => {
      const choices = swapRuleChoices(
        { id: 'a', mode: 'AND', prerequisiteIds: [] },
        { id: 'b', mode: 'AND', prerequisiteIds: ['y'] },
      );

      // The first node receives the rule of the second one; the second one receives an empty rule.
      expect(choices.first).toEqual({ mode: 'AND', prerequisiteIds: ['y'] });
      expect(choices.second).toEqual({ mode: 'AND', prerequisiteIds: [] });
    });

    it('keeps a grouped rule as a tree', () => {
      const nested = ruleGroup('AND', [
        ruleLeaf('x'),
        ruleGroup('OR', [ruleLeaf('y'), ruleLeaf('z')]),
      ]);

      const choices = swapRuleChoices(
        { id: 'a', mode: 'AND', prerequisiteIds: ['x', 'y', 'z'], rule: nested },
        { id: 'b', mode: 'AND', prerequisiteIds: [] },
      );

      expect(choices.second.rule).toEqual(nested);
      expect(choices.second.prerequisiteIds.sort()).toEqual(['x', 'y', 'z']);
      expect(choices.first.prerequisiteIds).toEqual([]);
    });

    it('drops the two nodes that traded places from their new rule, so no self loop is saved', () => {
      const choices = swapRuleChoices(
        { id: 'a', mode: 'AND', prerequisiteIds: ['b', 'x'] },
        { id: 'b', mode: 'AND', prerequisiteIds: ['a', 'y'] },
      );

      expect(choices.first.prerequisiteIds).toEqual(['y']);
      expect(choices.second.prerequisiteIds).toEqual(['x']);
    });

    it('turns a flat rule without prerequisites into the body that clears it', () => {
      const choices = swapRuleChoices(
        { id: 'a', mode: 'OR', prerequisiteIds: [], rule: flatRule('OR', []) },
        { id: 'b', mode: 'AND', prerequisiteIds: ['x'] },
      );

      expect(choices.first).toEqual({ mode: 'AND', prerequisiteIds: ['x'] });
      expect(choices.second).toEqual({ mode: 'AND', prerequisiteIds: [] });
    });
  });
});
