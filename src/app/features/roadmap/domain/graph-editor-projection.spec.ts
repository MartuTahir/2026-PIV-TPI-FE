import { describe, expect, it } from 'vitest';

import type { Activity, Section } from '../data-access/roadmap/roadmap.models';
import {
  EDITOR_COLUMNS,
  EDITOR_COLUMN_GAP,
  EDITOR_ROW_GAP,
  EDITOR_UNIT_GAP,
  editorNodesOf,
} from './graph-editor-projection';

function unit(id: string, count: number): Section {
  const activities: Activity[] = Array.from({ length: count }, (_, index) => ({
    id: `${id}-${index}`,
    name: `${id} ${index}`,
    type: 'theory',
    isMandatory: true,
    positionX: 0,
    positionY: 0,
  }));
  return { id, name: id, order: 0, xpThreshold: 0, activities };
}

describe('editorNodesOf layout', () => {
  it('wraps a long unit into rows so no row is wider than the column limit', () => {
    const nodes = editorNodesOf([unit('u1', 12), unit('u2', 2)]);
    const xs = new Set(nodes.map(node => node.x));

    expect(xs.size).toBe(EDITOR_COLUMNS);
    const u1 = nodes.filter(node => node.unitId === 'u1');
    expect(new Set(u1.map(node => node.y)).size).toBe(Math.ceil(12 / EDITOR_COLUMNS));
    expect(u1[EDITOR_COLUMNS].x).toBe(u1[0].x);
    expect(u1[EDITOR_COLUMNS].y).toBe(u1[0].y + EDITOR_ROW_GAP);
    expect(u1[1].x).toBe(u1[0].x + EDITOR_COLUMN_GAP);
  });

  it('starts each unit in its own band below the previous one', () => {
    const nodes = editorNodesOf([unit('u1', 7), unit('u2', 1)]);
    const lastOfU1 = Math.max(...nodes.filter(n => n.unitId === 'u1').map(n => n.y));
    const u2 = nodes.find(node => node.unitId === 'u2')!;

    expect(u2.y).toBe(lastOfU1 + EDITOR_ROW_GAP + EDITOR_UNIT_GAP);
    expect(u2.x).toBe(nodes[0].x);
  });
});
