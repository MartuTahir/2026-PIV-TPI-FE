import { describe, expect, it } from 'vitest';

import type { Activity, Connection, Section } from '../data-access/roadmap/roadmap.models';
import { nodeMoveViolations, sectionsWithNodeMoved } from './semantic-move';

function node(id: string, extra: Partial<Activity> = {}): Activity {
  return {
    id,
    name: id,
    type: 'theory',
    isMandatory: true,
    positionX: 0,
    positionY: 0,
    ...extra,
  };
}

function unit(id: string, activities: Activity[], extra: Partial<Section> = {}): Section {
  return { id, name: id, order: 0, xpThreshold: 0, activities, ...extra };
}

describe('sectionsWithNodeMoved', () => {
  it('moves a node into a nested subsection and keeps its rule and coordinates', () => {
    const rule = { op: 'AND' as const, operands: [{ elementId: 'a' }] };
    const sections = [
      unit('u1', [node('a'), node('b', { rule, positionX: 40 })]),
      unit('u2', [], { subsections: [unit('z', [], { parentSectionId: 'u2' })] }),
    ];

    const moved = sectionsWithNodeMoved(sections, 'b', 'z');

    expect(moved?.[0].activities.map(activity => activity.id)).toEqual(['a']);
    expect(moved?.[1].subsections?.[0].activities).toEqual([node('b', { rule, positionX: 40 })]);
    expect(sections[0].activities).toHaveLength(2);
  });

  it('refuses a boundary node, an unknown node and an unknown target', () => {
    const sections = [unit('u1', [node('s', { boundary: 'start' }), node('a')])];

    expect(sectionsWithNodeMoved(sections, 's', 'u1')).toBeNull();
    expect(sectionsWithNodeMoved(sections, 'ghost', 'u1')).toBeNull();
    expect(sectionsWithNodeMoved(sections, 'a', 'ghost')).toBeNull();
  });
});

describe('nodeMoveViolations', () => {
  const connections: Connection[] = [{ id: 'ab', nodeOriginId: 'a', nodeDestinationId: 'b' }];

  it('allows a move across units and keeps every dependency (REPO-04)', () => {
    const sections = [unit('u1', [node('a'), node('b')]), unit('u2', [node('c')])];

    expect(nodeMoveViolations(sections, connections, 'a', 'u2')).toEqual([]);
  });

  it('does not blame the move for a dependency that was already invalid', () => {
    const optional = [
      unit('u1', [node('a', { isMandatory: false }), node('b')]),
      unit('u2', [node('c')]),
    ];

    expect(nodeMoveViolations(optional, connections, 'b', 'u2')).toEqual([]);
  });

  it('is null when the move itself is impossible', () => {
    expect(nodeMoveViolations([unit('u1', [node('a')])], [], 'a', 'ghost')).toBeNull();
  });
});
